import { createElement } from 'react';
import { dinero } from '../resumen/domain/resumen.js';
import { estadosCosto } from './domain/costos-operativos.js';
const diferencia = (value) => {
    if (value == null || !Number.isFinite(Number(value))) return '—';
    const rounded = Math.round(Number(value) * 100) / 100;
    const tone = rounded > 0 ? 'exceso' : rounded < 0 ? 'menor' : 'neutra';
    const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
    return createElement('span', { className: `costo-diferencia costo-diferencia--${tone}` }, `${sign}${dinero(Math.abs(rounded))}`);
};

const importe = (key) => ({
    key,
    label: key === 'estimado' ? 'Estimado' : 'Real',
    table: true,
    numeric: true,
    render: (r) =>
        r[key] == null
            ? r.concepto === 'COMBUSTIBLE'
                ? 'Pendiente de estimación'
                : 'Pendiente'
            : dinero(r[key]),
    format: (v, r) =>
        v == null
            ? r?.concepto === 'COMBUSTIBLE'
                ? 'Pendiente de estimación'
                : 'Pendiente'
            : dinero(v)
});
export const columns = [
    { key: 'fecha', label: 'Fecha', table: true },
    { key: 'concepto', label: 'Concepto', table: true },
    { key: 'estado_viaje', label: 'Estado del viaje', table: true },
    { key: 'placa', label: 'Vehículo', table: true },
    { key: 'chofer', label: 'Chofer', table: true },
    {
        ...importe('estimado'),
        render: (r) => (r.estimado == null ? '—' : dinero(r.estimado)),
        format: (v) => (v == null ? '—' : dinero(v))
    },
    importe('importe_real'),
    {
        key: 'diferencia',
        label: 'Diferencia',
        table: true,
        numeric: true,
        render: (r) => diferencia(r.diferencia),
        format: diferencia
    },
    {
        key: 'situacion',
        label: 'Situación',
        table: false,
        render: (r) => estadosCosto[r.situacion] ?? r.situacion,
        format: (v) => estadosCosto[v] ?? v
    }
];
export const combustibleColumns = [
    { key: 'placa', label: 'Vehículo' },
    ...['estimado', 'adquirido', 'diferencia'].map((key) => ({
        key,
        label: {
            estimado: 'Estimado de viajes',
            adquirido: 'Combustible adquirido',
            diferencia: 'Adquirido − estimado'
        }[key],
        numeric: true,
        format: key === 'diferencia' ? diferencia : dinero
    }))
];

// La consulta conserva todas las columnas originales.
export const gestionColumns = columns
    .filter(column => !['estado_viaje', 'diferencia'].includes(column.key))
    .map(column => column.key === 'situacion' ? { ...column, table: true } : column);
