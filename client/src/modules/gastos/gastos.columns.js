const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
export const columns = [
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
        render: row => row.monto == null ? '—' : moneda.format(Number(row.monto))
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
