import { CatalogoForm } from '../../../components/CatalogoConectado/CatalogoForm.jsx';
import { ResumenSeleccion } from '../../../components/SelectorMultiple/SelectorMultiple.jsx';
import { dinero } from '../../../domain/dinero.js';

export const renglonVacio = () => ({
    id_liquidacion: '', mes_desde: '', mes_hasta: '', concepto: '', importe: '',
    terminal: '', galones: '', tarifa: '', respaldo: ''
});

export function RenglonesFactura({ form, disponibles, saving }) {
    const renglones = form.values.renglones;
    const cambiar = (name, value) => form.change({ target: { name, value } });
    const actualizar = (index, name, value) => {
        const liquidacion = name === 'id_liquidacion' && disponibles.find(o => o.value === value)?.registro;
        const campos = liquidacion ? {
            id_liquidacion: value, mes_desde: liquidacion.periodo_inicio.slice(0, 7),
            mes_hasta: liquidacion.periodo_fin.slice(0, 7), importe: liquidacion.total_liquidacion,
            galones: liquidacion.total_galones
        } : { [name]: value };
        cambiar('renglones', renglones.map((row, i) => i === index ? { ...row, ...campos } : row));
    };
    const total = renglones.reduce((suma, row) => suma + Math.round(Number(String(row.importe).replace(',', '.')) * 100), 0) / 100;
    return <fieldset className="form-section" disabled={saving}>
        <legend>Renglones por período de servicio</legend>
        <CatalogoForm fields={[{ name: 'total_declarado', label: 'Total neto de la factura', type: 'text', required: true }]}
            values={form.values} change={form.change} saving={saving} />
        {renglones.map((row, i) => {
            const vinculada = Boolean(row.id_liquidacion);
            const opciones = disponibles.filter(o => o.value === row.id_liquidacion || !renglones.some(r => r.id_liquidacion === o.value));
            const fields = [
                { name: 'id_liquidacion', label: 'Liquidación confirmada (opcional)', type: 'select', source: 'opciones' },
                { name: 'concepto', label: 'Concepto', type: 'text', required: true, maxLength: 180 },
                { name: 'mes_desde', label: 'Mes de servicio', type: 'month', required: true, disabled: vinculada },
                { name: 'mes_hasta', label: 'Hasta el mes (opcional)', type: 'month', disabled: vinculada },
                { name: 'importe', label: 'Importe neto', type: 'text', required: true, disabled: vinculada },
                { name: 'terminal', label: 'Terminal (opcional)', type: 'text', maxLength: 120 },
                { name: 'galones', label: 'Galones (opcional)', type: 'text' },
                { name: 'tarifa', label: 'Tarifa por galón (opcional)', type: 'text' },
                { name: 'respaldo', label: vinculada ? 'Respaldo (opcional)' : 'Respaldo del renglón pendiente', type: 'textarea', required: !vinculada, maxLength: 500 }
            ];
            return <fieldset key={i} className="form-item-card">
                <legend>Renglón {i + 1}</legend>
                <CatalogoForm fields={fields} values={row} catalogos={{ opciones }} saving={saving}
                    change={({ target }) => actualizar(i, target.name, target.value)} />
                <button type="button" className="btn btn-outline" disabled={renglones.length === 1}
                    onClick={() => cambiar('renglones', renglones.filter((_, index) => index !== i))}>Quitar renglón</button>
            </fieldset>;
        })}
        <ResumenSeleccion as="div">
            <button type="button" className="btn btn-outline" disabled={renglones.length >= 200}
                onClick={() => cambiar('renglones', [...renglones, renglonVacio()])}>Agregar renglón</button>
            <span>Total de los renglones <strong>{dinero(total)}</strong></span>
        </ResumenSeleccion>
    </fieldset>;
}
