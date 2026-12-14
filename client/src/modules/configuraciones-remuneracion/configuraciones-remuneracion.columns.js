import { dinero } from '../../domain/dinero.js';
import { columnasVigencia } from '../../domain/vigencias.js';
const baseColumns = [
    {
        "key": "importe_diario",
        "label": "Importe diario",
        table: true,
        numeric: true,
        render: row => row.importe_diario == null ? '—' : dinero(Number(row.importe_diario))
    },
    {
        "key": "adicional_dia_especial",
        "label": "Adicional por día especial",
        table: true,
        numeric: true,
        render: row => row.adicional_dia_especial == null ? '—' : dinero(Number(row.adicional_dia_especial))
    },
    {
        "key": "id_configuracion_remuneracion",
        "label": "Código",
        table: false
    }
];

export const columns = columnasVigencia(baseColumns);
