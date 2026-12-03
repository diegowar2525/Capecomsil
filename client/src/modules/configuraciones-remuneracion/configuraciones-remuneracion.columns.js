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
        "key": "adicional_dia_especial",
        "label": "Adicional por día especial",
        table: true,
        numeric: true,
        render: row => row.adicional_dia_especial == null ? '—' : moneda.format(Number(row.adicional_dia_especial))
    },
    {
        "key": "id_configuracion_remuneracion",
        "label": "Código",
        table: false
    }
];

export const columns = columnasVigencia(baseColumns);
