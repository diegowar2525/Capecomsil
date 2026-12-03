import { columnasVigencia } from '../../domain/vigencias.js';
const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
const baseColumns = [
    {
        "key": "importe_diario",
        "label": "Importe diario",
        table: true,
        numeric: true,
        render: row => row.importe_diario == null ? '—' : moneda.format(Number(row.importe_diario))
    },
    {
        "key": "id_configuracion_viatico",
        "label": "Código",
        table: false
    }
];

export const columns = columnasVigencia(baseColumns);
