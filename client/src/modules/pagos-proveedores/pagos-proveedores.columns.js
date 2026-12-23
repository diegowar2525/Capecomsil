import { dinero } from '../../domain/dinero.js';
export const columns = [
    {key:'numero_recibo', label:'Recibo de Mechita', table:true},
    {
        "key": "numero_factura",
        "label": "N° Factura",
        table: true
    },
    {
        "key": "nombre_proveedor",
        "label": "Proveedor",
        table: true
    },
    {
        "key": "fecha_pago",
        "label": "Fecha de pago",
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
        "key": "forma_pago",
        "label": "Forma de pago",
        table: true
    },
    {
        "key": "numero_comprobante",
        "label": "Comprobante",
        table: true
    },
    {
        "key": "estado",
        "label": "Estado",
        table: true
    },
    {
        "key": "id_pago_proveedor",
        "label": "ID",
        table: false
    },
    {
        "key": "numero_cheque",
        "label": "N° Cheque",
        table: false
    }
];
