import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { CatalogoForm } from '../../../components/CatalogoConectado/CatalogoForm.jsx';
import { CatalogosInlineForm } from '../../../components/CatalogoConectado/CatalogosInlineForm.jsx';
import { compararOpciones } from '../../../domain/catalogoFiltros.js';
import { FacturaMantenimientoForm } from './FacturaMantenimientoForm.jsx';
import { servicioInicial } from '../domain/formulario.js';
import { tiposTrabajoApi } from '../services/mantenimiento.api.js';

const campoTrabajo = 'id_tipo_trabajo_mantenimiento';
const tiposTrabajo = [{ name: campoTrabajo, label: 'Trabajo realizado', api: tiposTrabajoApi }];
const normalizar = nombre => nombre?.trim().replace(/\s+/g, ' ').toLowerCase();

export function MantenimientoForm({ form, registro, catalogos, saving, fields, action, onBusy }) {
    catalogos = {...catalogos, pagos_directos: (registro?.pagos ?? []).filter(p=>p.id_pago_mantenimiento && p.estado==='REGISTRADO')
        .map(p=>({value:String(p.id_pago_mantenimiento),label:`${p.fecha} · ${p.monto} · ${p.numero_comprobante ?? 'Sin comprobante'}`}))};
    const creando = action.id === 'create' || action.id === 'edit';
    const trabajo = creando ? form.values : registro;
    const permitePlanes = trabajo?.clase === 'PREVENTIVO';
    const vinculados = new Set((registro?.cumplimientos ?? []).map(row => String(row.id_plan_mantenimiento_vehiculo)));
    const opciones = (catalogos.planes_cumplidos ?? []).filter(({ registro: plan, value }) =>
        plan.estado && String(plan.id_vehiculo) === String(trabajo?.id_vehiculo) && !vinculados.has(String(value))).sort(compararOpciones);
    const seleccion = form.values.planes_cumplidos ?? [];
    const nombreTrabajo = form.values.tipo ?? registro?.tipo;
    const trabajoHeredado = form.values.tipo === undefined && !registro?.id_tipo_trabajo_mantenimiento && registro?.tipo
        ? catalogos[campoTrabajo]?.find(opcion => normalizar(opcion.label) === normalizar(registro.tipo))
        : null;
    const formFields = fields.filter(field => !['planes_cumplidos','factura'].includes(field.name)
        && (field.name !== 'recibo_mechita' || action.id === 'create')).map(field => ({
        ...field,
        ...(field.name === 'modalidad_pago' && action.id === 'edit' && registro?.id_factura_proveedor ? {options:[{value:'EXISTENTE',label:'Con factura'},{value:'DIRECTO',label:'Sin factura'}]} : {}),
        disabled: action.id === 'edit' && (['modalidad_pago', 'id_factura_proveedor'].includes(field.name) || (registro?.id_factura_proveedor && field.name === 'id_proveedor')),
        required: field.name === campoTrabajo ? action.id === 'create'
            : field.name === 'id_proveedor' && form.values.modalidad_pago !== 'DIRECTO' ? true : field.required
    }));
    const change = event => {
        if (event.target.name === 'tipo') {
            const factura = form.values.factura ?? {};
            const servicio = {...servicioInicial(event.target.value),...factura.detalles?.[0],tipo_concepto:'SERVICIO',descripcion:event.target.value};
            form.change({target:{name:'factura',value:{...factura,detalles:[servicio,...(factura.detalles ?? []).slice(1)]}}});
        }
        if (['clase', 'id_vehiculo'].includes(event.target.name)) {
            form.change({ target: { name: 'planes_cumplidos', value: [] } });
        }
        form.change(event);
    };
    return <>
        {creando ? <CatalogosInlineForm fields={formFields}
            form={{ ...form, change, values: { ...form.values, [campoTrabajo]: form.values[campoTrabajo] || trabajoHeredado?.value || '' } }}
            saving={saving} catalogos={catalogos} descriptors={tiposTrabajo} onBusy={onBusy}
            onSelected={(_campo, tipo) => change({ target: { name: 'tipo', value: tipo?.nombre ?? '' } })} />
            : <CatalogoForm fields={formFields} values={form.values} change={change} saving={saving} catalogos={catalogos} />}
        {action.id === 'edit' && nombreTrabajo && !form.values[campoTrabajo] && !trabajoHeredado &&
            <NotasDetalle items={[`Trabajo registrado: ${nombreTrabajo}.`]} />}
        {creando && form.values.modalidad_pago === 'NUEVA' && <FacturaMantenimientoForm field={fields.find(field=>field.name==='factura')}
            factura={form.values.factura} trabajo={nombreTrabajo} change={change} saving={saving} catalogos={catalogos} />}
        {creando && form.values.modalidad_pago === 'DIRECTO' && <NotasDetalle texto={form.values.recibo_mechita ? 'El recibo se incluye en el consumo mensual sin pago al taller.' : 'El total se registra como pago directo en el día del mantenimiento.'} />}
        {creando && form.values.modalidad_pago === 'EXISTENTE' && <NotasDetalle texto="El importe del trabajo será el total de la factura seleccionada. Los abonos se registran en Pagos a proveedores." />}
        {permitePlanes && fields.some(field => field.name === 'planes_cumplidos') && <fieldset className="planes-cumplidos" disabled={saving}>
            <legend>Vincular planes realizados{action.id === 'fulfill' ? '' : ' (opcional)'}</legend>
            <NotasDetalle texto="Marca únicamente las tareas realizadas en este trabajo. Al guardar se actualizará el próximo vencimiento del plan." />
            {!trabajo.id_vehiculo ? <NotasDetalle texto="Selecciona primero el vehículo." /> : <>
                {!opciones.length && <NotasDetalle role="status" texto="No hay planes activos pendientes de vincular para este vehículo." />}
                <div className="planes-cumplidos__lista">{opciones.map(({ value, registro: plan }) => <label key={value} className="planes-cumplidos__opcion">
                    <input type="checkbox" checked={seleccion.includes(String(value))} onChange={event => form.change({
                        target: {
                            name: 'planes_cumplidos', value: event.target.checked ? [...seleccion, String(value)] : seleccion.filter(id => id !== String(value))
                        }
                    })} />
                    <span><strong>{plan.nombre}</strong><small>{plan.placa} · Cada {Number(plan.intervalo_km).toLocaleString('es-EC')} km</small></span>
                </label>)}</div>
                <p role="status">{seleccion.length} planes seleccionados</p>
            </>}
        </fieldset>}
    </>;
}
