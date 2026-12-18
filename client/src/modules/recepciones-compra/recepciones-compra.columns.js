export const columns = [
    { key: 'numero_factura', label: 'Factura', table: true },
    { key: 'nombre_proveedor', label: 'Proveedor', table: true },
    {
        "key": "id_recepcion_compra",
        "label": "Código",
        table: true
    },
    {
        "key": "fecha_recepcion",
        "label": "Fecha",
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
    }
];

export const columnasProductosRecibidos = [
    { key: 'descripcion', label: 'Producto' },
    { key: 'cantidad_recibida', label: 'Cantidad recibida' },
    { key: 'observacion', label: 'Observación' }
];
