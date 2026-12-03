import { columnasVigencia } from '../../domain/vigencias.js';
const baseColumns = [
    {
        "key": "consumo_galones_km",
        "label": "Consumo (galones/km)",
        table: true
    },
    {
        "key": "precio_por_galon",
        "label": "Precio por galón",
        table: true
    },
    {
        "key": "id_configuracion_combustible",
        "label": "Código",
        table: false
    }
];

export const columns = columnasVigencia(baseColumns);
