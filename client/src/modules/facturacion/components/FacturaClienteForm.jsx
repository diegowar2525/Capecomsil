import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { CatalogoForm } from '../../../components/CatalogoConectado/CatalogoForm.jsx';
import { OpcionSeleccion, SelectorMultiple } from '../../../components/SelectorMultiple/SelectorMultiple.jsx';
import { compararOpciones } from '../../../domain/catalogoFiltros.js';
import { fields } from '../facturacion.fields.js';
import { RenglonesFactura, renglonVacio } from './RenglonesFactura.jsx';

export function FacturaClienteForm({ form, catalogos, saving }) {
    const disponibles = (catalogos.id_liquidaciones ?? []).filter(option =>
        !option.disabled && String(option.registro.id_empresa) === String(form.values.id_empresa));
    const seleccion = new Set((form.values.id_liquidaciones ?? []).map(String));
    const elegidas = disponibles.filter(option => seleccion.has(option.value));
    const set = value => form.change({ target: { name: 'id_liquidaciones', value } });
    const change = event => {
        if (event.target.name === 'id_empresa') {
            set([]);
            if (form.values.renglones) form.change({ target: { name: 'renglones', value: [renglonVacio()] } });
        }
        form.change(event);
    };
    const dinero = value => new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(value);
    return <>
        <CatalogoForm fields={fields.filter(field => field.name !== 'id_liquidaciones')}
            values={form.values} change={change} saving={saving} catalogos={catalogos} />
        <OpcionSeleccion label={<span>Repartir por renglones y períodos de servicio</span>}
            checked={Boolean(form.values.renglones)} disabled={saving} resaltar={false}
            onChange={checked => form.change({ target: { name: 'renglones', value: checked ? [renglonVacio()] : null } })} />
        {form.values.renglones ? <RenglonesFactura form={form} disponibles={disponibles} saving={saving} />
            : <SelectorMultiple title="Liquidaciones confirmadas" counter={`${elegidas.length} seleccionadas`}
                options={[...disponibles].sort(compararOpciones).map(option => ({ id: option.value, label: <span>{option.label}</span> }))}
                selected={seleccion} onChange={set} onSelectAll={() => set(disponibles.map(option => option.value))} disabled={saving}
                fallback={!form.values.id_empresa ? <NotasDetalle texto="Selecciona la empresa para ver sus liquidaciones disponibles." />
                    : !disponibles.length ? <NotasDetalle texto="No hay liquidaciones confirmadas disponibles para esta empresa." /> : null}
                summary={<><span>Total neto de la factura</span>
                    <strong>{dinero(elegidas.reduce((sum, option) => sum + Number(option.registro.total_liquidacion), 0))}</strong></>} />}
    </>;
}
