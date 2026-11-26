const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
export const columns = [
    {
        "key": "numero_factura",
        "label": "Factura",
        table: true
    },
    {
        "key": "nombre_empresa",
        "label": "Empresa",
        table: true
    },
    {
        "key": "fecha_pago",
        "label": "Fecha",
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
        "key": "forma_pago",
        "label": "Forma de pago",
        table: true
    },
    {
        "key": "estado",
        "label": "Estado",
        table: true
    },
    {
        "key": "id_pago",
        "label": "ID",
        table: false
    }
];
