const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
export const columns = [
    {
        "key": "placa",
        "label": "Vehículo",
        table: true
    },
    {
        "key": "fecha_inicio",
        "label": "Fecha",
        table: true
    },
    {
        "key": "tipo",
        "label": "Tipo",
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
        "key": "nombre_proveedor",
        "label": "Proveedor",
        table: true
    },
    {
        "key": "descripcion",
        "label": "Descripción",
        table: true
    },
    {
        "key": "estado",
        "label": "Estado",
        table: true
    },
    {
        "key": "id_mantenimiento",
        "label": "ID",
        table: false
    }
];
