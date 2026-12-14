import { dinero } from '../../domain/dinero.js';
export const columns = [
    {
        "key": "id_remuneracion_chofer",
        table: false,
        "label": "Código"
    },
    {
        "key": "nombre_chofer",
        "label": "Chofer"
    },
    {
        "key": "fecha",
        "label": "Fecha"
    },
    {
        "key": "total",
        render: row => dinero(Number(row.total ?? 0)),
        "label": "Total"
    },
    {
        "key": "costo_asignado",
        render: row => dinero(Number(row.costo_asignado ?? 0)),
        "label": "Distribuido en viajes"
    },
    {
        "key": "costo_sin_asignar",
        render: row => dinero(Number(row.costo_sin_asignar ?? 0)),
        "label": "Sin distribuir en viajes"
    }
];
