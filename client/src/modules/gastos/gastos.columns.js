import { dinero } from '../../domain/dinero.js';
export const columns = [
    { key: 'numero_recibo', label: 'Recibo de Mechita', table: true, render: r => r.numero_recibo ?? '—' },
    { key: 'pagado_por', label: 'Quién cubrió el gasto', table: false,
        render: r => r.pagado_por === 'CAPECOMSIL' ? 'Capecomsil' : 'Mechita' },
    { key: 'nombre_categoria_gasto', label: 'Categoría', table: true },
    {
        "key": "fecha",
        "label": "Fecha",
        table: true
    },
    {
        "key": "descripcion",
        "label": "Descripción",
        table: true
    },
    {
        "key": "monto",
        "label": "Monto",
        table: true,
        numeric: true,
        render: row => row.monto == null ? '—' : dinero(Number(row.monto))
    },
    {
        "key": "placa",
        "label": "Vehículo",
        table: true
    },
    {
        "key": "nombre_proveedor",
        "label": "Proveedor",
        table: true
    },
    {
        "key": "estado",
        "label": "Estado",
        table: true
    },
    {
        "key": "id_gasto",
        "label": "ID",
        table: false
    },
    {
        "key": "numero_comprobante",
        "label": "Comprobante",
        table: false
    }
];
