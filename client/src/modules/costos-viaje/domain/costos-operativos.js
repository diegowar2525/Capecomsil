import { prepararCampos } from '../../../domain/catalogo.js';
import { dinero } from '../../../domain/dinero.js';
export const estadosCosto = {
    PENDIENTE_RESOLVER: 'Pendiente de resolver',
    PENDIENTE_ESTIMACION: 'Pendiente de estimación',
    PENDIENTE_PAGO: 'Pendiente de pago',
    RECIBO_MECHITA: 'Recibo de Mechita',
    PAGADO: 'Pagado',
    SIN_COSTO: 'Sin costo',
    AUTOMATICO: 'Automático',
    CALCULADO: 'Calculado automáticamente'
};
export const hoy = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(
        new Date()
    );
const sumar = (items, key) =>
    items.reduce(
        (total, r) => total + Math.round(Number(r[key] ?? 0) * 100),
        0
    ) / 100;
export function resumirCostos(data) {
    const rows = (data?.rows ?? []).map((r) => ({
        ...r,
        diferencia:
            r.importe_real == null || r.estimado == null
                ? null
                : Number(r.importe_real) - Number(r.estimado)
    }));
    return {
        rows,
        totals: {
            estimado: sumar(rows, 'estimado'),
            importe_real: sumar(rows, 'importe_real'),
            diferencia: rows.every((r) => r.diferencia != null)
                ? sumar(rows, 'diferencia')
                : null
        },
        fuelTotals: Object.fromEntries(
            ['estimado', 'adquirido', 'diferencia'].map((key) => [
                key,
                sumar(data?.combustible ?? [], key)
            ])
        )
    };
}
export function presentarCosto(r) {
    return {
        ...r,
        situacion: estadosCosto[r.situacion] ?? r.situacion,
        viajes: (r.viajes ?? []).join(', ') || '—',
        ...Object.fromEntries(
            ['estimado', 'importe_real', 'total_factura', 'pagado_factura'].map(
                (key) => [key, r[key] == null ? '—' : dinero(r[key])]
            )
        )
    };
}
export function prepararResolucion(action, values, fields, rows, puedePagar) {
    const v = prepararCampos(fields, values);
    if (action.id === 'reabrir' || action.id === 'corregir') return v;
    return {
        ...v,
        pagado: v.resolucion === 'FACTURA' && puedePagar && v.pagado === true,
        costos: rows.map((r, i) => ({
            clave: r.clave,
            importe: v['importe_' + i]
        }))
    };
}

export function prepararAgrupacionRecibo(rows, values, idRecibo, claveReferencia) {
    const pendientes = rows.filter(row => row.situacion === 'PENDIENTE_RESOLVER');
    return {
        id_recibo_mechita: idRecibo,
        referencia_clave: claveReferencia,
        motivo: values.motivo,
        costos: pendientes.map((row, index) => ({
            clave: row.clave,
            importe: values['importe_' + index]
        }))
    };
}

export function seleccionCostos(rows, seleccion) {
    const disponibles = rows.filter(row => row.situacion === 'PENDIENTE_RESOLVER' ||
        (row.situacion === 'RECIBO_MECHITA' && row.id_recibo_mechita));
    const claves = new Set(seleccion);
    const seleccionados = disponibles.filter(row => claves.has(row.clave));
    const pendientes = seleccionados.filter(row => row.situacion === 'PENDIENTE_RESOLVER');
    const vinculados = seleccionados.filter(row => row.situacion === 'RECIBO_MECHITA' && row.id_recibo_mechita);
    const recibos = [...new Set(vinculados.map(row => String(row.id_recibo_mechita)))];
    return {
        disponibles, seleccionados, pendientes, vinculados,
        puedeAgruparConRecibo: pendientes.length > 0 && vinculados.length > 0 && recibos.length === 1,
        recibosCompatibles: recibos.length <= 1,
        totalEstimado: sumar(seleccionados, 'estimado')
    };
}

export const MAX_COSTOS_RESOLUCION = 10;

export function seleccionarClavesCostos(actual, claves, checked) {
    const conjunto = new Set(claves);
    return checked
        ? [...new Set([...actual, ...claves])].slice(0, MAX_COSTOS_RESOLUCION)
        : actual.filter(clave => !conjunto.has(clave));
}
