import { columnasVigencia } from '../../domain/vigencias.js';
const baseColumns = [
    {
        "key": "nombre_gasolinera",
        "label": "Gasolinera",
        table: true
    },
    {
        "key": "capacidad_galones",
        "label": "Capacidad (galones)",
        table: true
    },
    {
        "key": "valor_por_galon",
        "label": "Valor por galón",
        table: true
    },
    {
        "key": "id_tarifa_capacidad",
        "label": "Código",
        table: false
    }
];

export const columns = columnasVigencia(baseColumns);
