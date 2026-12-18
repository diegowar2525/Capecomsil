export const fields = [
    { name: 'id_factura_proveedor', label: 'Factura', type: 'select', source: 'id_factura_proveedor', required: true },
    { name: 'fecha_recepcion', label: 'Fecha de recepción', type: 'date', required: true },
    { name: 'numero_comprobante', label: 'Comprobante', maxLength: 100 },
    { name: 'observacion', label: 'Observación', type: 'textarea' },
    {
        name: 'detalles', label: 'Producto recibido', type: 'rows', minRows: 1,
        fields: [
            { name: 'id_detalle_factura_proveedor', label: 'Detalle de factura', type: 'select',
                source: 'id_detalle_factura_proveedor', required: true },
            { name: 'cantidad_recibida', label: 'Cantidad recibida', type: 'number', required: true, min: .01, step: .01 },
            { name: 'observacion', label: 'Observación', type: 'textarea' }
        ]
    }
];
