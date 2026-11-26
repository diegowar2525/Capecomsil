import { dinero } from '../resumen/domain/resumen.js';
import { estadosCosto } from './domain/costos-operativos.js';
const importe = (key) => ({
    key,
    label: key === 'estimado' ? 'Estimado' : 'Real',
    table: true,
    numeric: true,
    render: (r) =>
        r[key] == null
            ? r.concepto === 'COMBUSTIBLE'
                ? 'Por abastecimiento'
                : 'Pendiente'
            : dinero(r[key]),
    format: (v, r) =>
        v == null
            ? r?.concepto === 'COMBUSTIBLE'
                ? 'Por abastecimiento'
                : 'Pendiente'
            : dinero(v)
});
export const columns = [
    { key: 'fecha', label: 'Fecha', table: true },
    { key: 'concepto', label: 'Concepto', table: true },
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
        label: 'Real − estimado',
        table: true,
        numeric: true,
        render: (r) => (r.diferencia == null ? '—' : dinero(r.diferencia)),
        format: (v) => (v == null ? '—' : dinero(v))
    },
    {
        key: 'situacion',
        label: 'Situación',
        table: true,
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
        format: dinero
    }))
];
