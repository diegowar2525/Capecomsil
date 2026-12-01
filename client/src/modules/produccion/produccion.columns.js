import { importeVisual, ingresoVisual, salidaVisual } from '../../domain/importeVisual.js';
export const columns = [
    { key: 'placa', label: 'Placa' }, { key: 'viajes', label: 'Viajes', numeric: true },
    { key: 'entregas', label: 'Entregas', numeric: true }, { key: 'galones', label: 'Galones', numeric: true },
    ...[['ingresos','Ingresos'],['costo_estimado','Costo estimado'],['margen_estimado','Margen estimado']].map(([key, label]) => {
        const format = key === 'costo_estimado' ? salidaVisual : key === 'ingresos' ? ingresoVisual : importeVisual;
        return { key, label, numeric: true, format, render: row => format(row[key]) };
    }),
    { key: 'participacion', label: '% ingresos', numeric: true, format: value => `${Number(value).toFixed(2)}%`, render: row => `${Number(row.participacion).toFixed(2)}%` }
];
