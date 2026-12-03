import { columnasVigencia } from '../../domain/vigencias.js';
const baseColumns = [
    {
        "key": "nombre_gasolinera",
        "label": "Gasolinera",
        table: true
    },
    {
        "key": "nombre_terminal",
        "label": "Terminal",
        table: true
    },
    {
        "key": "valor_por_galon",
        "label": "Valor por galón",
        table: true
    },
    {
        "key": "id_tarifa",
        "label": "Código",
        table: false
    }
];

export const columns = columnasVigencia(baseColumns);
