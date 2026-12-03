import { columnasVigencia } from '../../domain/vigencias.js';
const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
const baseColumns = [
    {
        "key": "nombre_trayecto",
        "label": "Trayecto",
        table: true
    },
    {
        "key": "importe",
        "label": "Importe",
        table: true,
        numeric: true,
        render: row => row.importe == null ? '—' : moneda.format(Number(row.importe))
    },
    {
        "key": "id_configuracion_peaje_trayecto",
        "label": "Código",
        table: false
    }
];

export const columns = columnasVigencia(baseColumns);
