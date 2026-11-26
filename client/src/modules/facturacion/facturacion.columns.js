const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
export const columns = [
    {
        "key": "numero_factura",
        "label": "N.º factura",
        table: true
    },
    {
        "key": "nombre_empresa",
        "label": "Empresa",
        table: true
    },
    {
        "key": "valor_neto",
        "label": "Total a cobrar",
        table: true,
        numeric: true,
        render: row => row.valor_neto == null ? '—' : moneda.format(Number(row.valor_neto))
    },
    {
        "key": "total_cobrado",
        "label": "Cobrado",
        table: true,
        numeric: true,
        render: row => row.total_cobrado == null ? '—' : moneda.format(Number(row.total_cobrado))
    },
    {
        "key": "saldo",
        "label": "Pendiente",
        table: true,
        numeric: true,
        render: row => row.saldo == null ? '—' : moneda.format(Number(row.saldo))
    },
    {
        "key": "estado_cobro",
        "label": "Cobranza",
        table: true
    },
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
        "key": "id_factura",
        "label": "ID",
        table: false
    },
    {
        "key": "liquidaciones_resumen",
        "label": "Liquidaciones",
        table: false
    }
];
