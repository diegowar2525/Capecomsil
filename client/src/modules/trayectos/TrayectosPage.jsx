import { AltaHistorica } from './AltaHistorica.jsx';
import { filters } from './trayectos.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { CatalogoForm } from '../../components/CatalogoConectado/CatalogoForm.jsx';
import { CatalogoDetalle } from '../../components/CatalogoConectado/CatalogoDetalle.jsx';
import { CatalogoPanel } from '../../components/CatalogoConectado/CatalogoPanel.jsx';
import { RecorridoDetalle } from '../viajes/components/RecorridoDetalle.jsx';
import { useAuth } from '../auth/hooks/useAuth.js';
import { useCatalogo } from '../../hooks/useCatalogo.js';
import { requestJson } from '../../services/http.js';
import { fields } from './trayectos.fields.js';
import { page } from './trayectos.config.js';
import { api } from './services/trayectos.api.js';
import { prepare, initial } from './domain/trayectos.js';
import { agruparTrayectos } from './domain/agrupacion.js';
import { TrayectoForm } from './TrayectoForm.jsx';
import { campoPeaje, dineroPeaje, totalPeajes } from './domain/peajes.js';
import { mostrarInstante } from '../../domain/vigencias.js';
import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';

const vueltaFields = [
    { name: 'kilometros_vuelta', label: 'Kilómetros de vuelta', type: 'number', min: .01, step: .01, required: true },
    { name: 'estado_vuelta', label: 'Vuelta activa', type: 'checkbox', defaultChecked: true },
    { name: 'observacion_vuelta', label: 'Observación de vuelta', type: 'textarea' }
];
const campoViatico = { name: 'viatico', label: 'Viático por viaje', type: 'money', min: 0, step: .01, placeholder: 'Sin configurar' };
const salida = registro => registro.sentidos?.find(r => r.id_terminal_origen && r.id_gasolinera_destino);
const combinedFields = [...fields, { name: 'ida_vuelta', label: 'Incluir vuelta', type: 'checkbox' }, ...vueltaFields, campoPeaje(), campoPeaje(true), campoViatico];
const listar = async signal => agruparTrayectos(await api.listar(signal));
const consultar = async (id, signal) => {
    const grupo = (await listar(signal)).find(r => r.id_trayecto === Number(id));
    if (!grupo) throw new Error('El registro cambió. Actualiza el listado.');
    return grupo;
};
const combinedApi = {
    ...api, listar, consultar,
    crear: async data => { const rows = await requestJson('/api/trayectos/combinados', { method: 'POST', data }); return consultar(rows[0].id_trayecto); },
    actualizar: async (id, data) => { await requestJson(`/api/trayectos/combinados/${id}`, { method: 'PUT', data }); return consultar(id); },
    eliminar: (id, registro) => requestJson(`/api/trayectos/combinados/${id}`, { method: 'DELETE', data: { id_vuelta: registro.sentidos[1]?.id_trayecto } })
};
function FormularioCombinado(props) {
    const { permisos } = useAuth();
    const { tipo_origen, tipo_destino, ida_vuelta } = props.form.values;
    const vueltaGuardada = Boolean(props.registro?.sentidos?.[1]);
    const puedeIncluirVuelta = !vueltaGuardada && permisos.includes('catalogos.crear');
    const admiteViatico = (tipo_origen === 'TERMINAL' && tipo_destino === 'GASOLINERA')
        || (ida_vuelta && tipo_origen === 'GASOLINERA' && tipo_destino === 'TERMINAL');
    const actual = salida(props.registro ?? {})?.viatico;
    const permiso = actual == null ? 'configuraciones.crear' : 'configuraciones.editar';
    const viaticoField = { ...campoViatico, disabled: !permisos.includes(permiso) &&
        !(actual != null && permisos.includes('configuraciones.eliminar')) };
    const vigenciaHistorica = (ruta, concepto) => {
        return props.action.id === 'edit' && ruta && <AltaHistorica ruta={ruta} concepto={concepto}
            saving={props.saving} onBusy={props.onBusy} onSaved={alta => props.onSaved('historico', alta)} />;
    };
    return <>
        <TrayectoForm {...props} title="Ida">{vigenciaHistorica(props.registro?.sentidos?.[0], 'peaje')}</TrayectoForm>
        {(ida_vuelta || puedeIncluirVuelta) && <TrayectoForm {...props} title="Vuelta" reverse
            formFields={vueltaFields} vueltaDeshabilitada={!puedeIncluirVuelta}>{vigenciaHistorica(props.registro?.sentidos?.[1], 'peaje')}</TrayectoForm>}
        <p><strong>Peaje total: {totalPeajes(props.form.values.ida_vuelta ? [props.form.values.peaje, props.form.values.peaje_vuelta] : [props.form.values.peaje])}</strong></p>
        {admiteViatico && <CatalogoPanel enabled title="Viático del trayecto">
            <CatalogoForm fields={[viaticoField]} values={props.form.values} change={props.form.change} saving={props.saving} />
            <NotasDetalle texto="Se aplica una vez por viaje y cubre el regreso. Usa cero para desactivar el viático programado." />
            {vigenciaHistorica(salida(props.registro ?? {}), 'viatico')}
        </CatalogoPanel>}
        {tipo_origen && tipo_destino && !admiteViatico &&
            <NotasDetalle className="recorrido-aviso-advertencia trayecto-aviso-viatico"
                texto="No se puede configurar el viático en este trayecto. El viático se asigna a la salida de un terminal hacia una gasolinera." />}
    </>;
}
const definition = {
    page: { ...page, subtitle: 'Configura el recorrido de ida y vuelta, sus peajes y el viático por viaje.' }, api: combinedApi,
    rowKey: 'id_trayecto', permissionResource: 'catalogos', fields: combinedFields,
    initial: registro => ({
        ...initial(registro), ida_vuelta: Boolean(registro.sentidos?.[1]),
        peaje: registro.peaje ?? '', peaje_vuelta: registro.sentidos?.[1]?.peaje ?? '',
        viatico: salida(registro)?.viatico ?? '',
        kilometros_vuelta: registro.sentidos?.[1]?.kilometros ?? '', estado_vuelta: registro.sentidos?.[1]?.estado ?? true,
        observacion_vuelta: registro.sentidos?.[1]?.observacion ?? ''
    }),
    prepare: (values, catalogos, registro) => {
        const ida = prepare(values);
        const vuelta = values.ida_vuelta ? prepare({
            ...values, kilometros: values.kilometros_vuelta, estado: values.estado_vuelta, observacion: values.observacion_vuelta,
            tipo_origen: values.tipo_destino, tipo_destino: values.tipo_origen,
            id_terminal_origen: values.id_terminal_destino, id_gasolinera_origen: values.id_gasolinera_destino,
            id_terminal_destino: values.id_terminal_origen, id_gasolinera_destino: values.id_gasolinera_origen
        }) : null;
        ida.peaje = values.peaje === '' || values.peaje == null ? null : values.peaje;
        if (vuelta) vuelta.peaje = values.peaje_vuelta === '' || values.peaje_vuelta == null ? null : values.peaje_vuelta;
        const permiteViatico = [ida, vuelta].some(r => r?.id_terminal_origen && r.id_gasolinera_destino);
        const viatico = values.viatico ?? '';
        const previo = salida(registro ?? {})?.viatico ?? '';
        return { ida, vuelta, id_vuelta: registro?.sentidos?.[1]?.id_trayecto,
            ...(permiteViatico && String(viatico) !== String(previo) ? { viatico: viatico === '' ? null : viatico } : {}) };
    },
    renderForm: props => <FormularioCombinado {...props} />,
    detailFields: [],
    detailActions: () => [],
    successMessages: { historico: 'Vigencia histórica guardada.' },
    renderDetailFooter: ({ registro }) => <div className="trayecto-sentidos-detalle">
        {registro.sentidos.map((r, index) => <RecorridoDetalle key={r.id_trayecto} rows={[{ ...r, orden: 1 }]}
            title={index ? 'Vuelta' : 'Ida'} tramoLabel={index ? 'Vuelta' : 'Ida'} showTotal={false}>
            <dl className="trayecto-sentido-datos">
                <div><dt>Estado</dt><dd><span className={`badge ${r.estado ? 'badge-success' : 'badge-danger'}`}>{r.estado ? 'Activo' : 'Inactivo'}</span></dd></div>
                <div><dt>Peaje vigente</dt><dd>{r.peaje == null ? 'Sin configurar' : dineroPeaje(r.peaje)}</dd></div>
                {r.peaje != null && <div><dt>Vigencia</dt><dd>Desde {r.peaje_desde} · {r.peaje_hasta ? `Hasta ${r.peaje_hasta}` : 'Indefinida'}</dd></div>}
                {r === salida(registro) && <>
                    <div><dt>Viático por viaje</dt><dd>{r.viatico == null ? 'Sin configurar' : dineroPeaje(r.viatico)}</dd></div>
                    {r.viatico_vigente_desde && <div><dt>Vigencia del viático</dt><dd>Desde {mostrarInstante(r.viatico_vigente_desde)} · {r.viatico_vigente_hasta ? `Hasta ${mostrarInstante(r.viatico_vigente_hasta)}` : 'Indefinida'}</dd></div>}
                </>}
            </dl>
            <CatalogoDetalle registro={r} fields={[{ name: 'observacion', label: 'Observación', type: 'textarea' }]} />
        </RecorridoDetalle>)}
        <CatalogoPanel enabled title="Resumen del trayecto">
            <dl className="catalogo-detalle__campos">
                <div className="catalogo-detalle__campo">
                    <dt>Kilómetros totales</dt>
                    <dd>{registro.sentidos.reduce((total, r) => total + Number(r.kilometros), 0).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km</dd>
                </div>
                <div className="catalogo-detalle__campo">
                    <dt>Peaje total</dt>
                    <dd>{totalPeajes(registro.sentidos.map(r => r.peaje))}</dd>
                </div>
            </dl>
            <div className="form-actions">
                <a className="btn btn-outline" href="#/configuraciones-peaje-trayecto">Consultar historial de peajes y viáticos</a>
            </div>
        </CatalogoPanel>
    </div>,
    filters,
    columns: [
        { key: 'nombre', label: 'Trayecto', table: true },
        { key: 'modalidad', label: 'Sentidos', table: true },
        { key: 'kilometros_totales', label: 'Km totales', table: true, numeric: true, render: row => Number(row.kilometros_totales).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
        { key: 'peaje_total', label: 'Peaje total', table: true, render: row => totalPeajes(row.sentidos.map(r => r.peaje)) },
        { key: 'viatico', label: 'Viático por viaje', table: true, render: row => {
            const ida = salida(row);
            if (!ida) return <span className="badge badge-warning">No se puede configurar</span>;
            return ida.viatico == null ? 'Sin configurar' : dineroPeaje(ida.viatico);
        } },
        { key: 'estado_grupo', label: 'Estado', table: true }
    ]
};
export function TrayectosPage() {
    return <CatalogoConectado definition={definition} controller={useCatalogo(combinedApi, 'id_trayecto')} />;
}
