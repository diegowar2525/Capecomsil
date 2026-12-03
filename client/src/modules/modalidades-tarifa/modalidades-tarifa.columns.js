import { columnasVigencia } from '../../domain/vigencias.js';
const baseColumns = [
    {
        "key": "nombre_gasolinera",
        "label": "Gasolinera",
        table: true
    },
    {
        "key": "modalidad",
        "label": "Modalidad",
        table: true
    },
    {
        "key": "id_modalidad_tarifa",
        "label": "Código",
        table: false
    }
];

export const columns = columnasVigencia(baseColumns);
