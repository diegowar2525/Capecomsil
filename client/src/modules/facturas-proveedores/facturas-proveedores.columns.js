import { dinero } from '../../domain/dinero.js';
export const columns = [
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
    {key:'categoria',label:'Categoría',table:true},
    {key:'descripcion_compra',label:'Descripción',table:false},
    {
        "key": "total",
        "label": "Total",
        table: true,
        numeric: true,
        render: row => row.total == null ? '—' : dinero(Number(row.total))
    },
    {
        "key": "total_pagado",
        "label": "Pagado",
        table: true,
        numeric: true,
        render: row => row.total_pagado == null ? '—' : dinero(Number(row.total_pagado))
    },
    {
        "key": "saldo_pendiente",
        "label": "Saldo",
        table: true,
        numeric: true,
        render: row => row.saldo_pendiente == null ? '—' : dinero(Number(row.saldo_pendiente))
    },
    {
        "key": "estado_pago",
        "label": "Estado de pago",
        table: true,
        render: row => row.estado_pago === 'LIQUIDADA_POR_AJUSTE' ? 'Liquidada por ajuste' : row.estado_pago
    },
    { key: 'importe_ajuste_cierre', label: 'Ajuste de cierre', table: false,
        render: row => Number(row.importe_ajuste_cierre) > 0 ? dinero(row.importe_ajuste_cierre) : '—' },
    { key: 'motivo_ajuste_cierre', label: 'Motivo del ajuste', table: false },
    {
        "key": "fecha_emision",
        "label": "Emisión",
        table: true
    },
    {
        "key": "fecha_vencimiento",
        "label": "Vencimiento",
        table: true
    },
    {
        "key": "estado",
        "label": "Estado",
        table: true
    },
    {
        "key": "id_factura_proveedor",
        "label": "ID",
        table: false
    },
    {
        "key": "subtotal",
        "label": "Subtotal",
        render: row => row.importe_final_sin_desglose ? 'Sin desglose' : dinero(Number(row.subtotal)),
        table: false
    },
    {
        "key": "descuento_total",
        "label": "Descuento",
        table: false
    },
    {
        "key": "impuestos",
        "label": "Impuestos",
        render: row => row.importe_final_sin_desglose ? 'Incluidos en el total, sin desglose' : dinero(Number(row.impuestos)),
        table: false
    }
];
