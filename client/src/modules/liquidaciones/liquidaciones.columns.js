const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
export const columns = [
    {
        "key": "id_liquidacion",
        "label": "N° Liquidación",
        table: true
    },
    {
        "key": "nombre_gasolinera",
        "label": "Gasolinera",
        table: true
    },
    {
        "key": "periodo_inicio",
        "label": "Desde",
        table: true
    },
    {
        "key": "periodo_fin",
        "label": "Hasta",
        table: true
    },
    {
        "key": "total_galones",
        "label": "Galones",
        table: true
    },
    {
        "key": "total_liquidacion",
        "label": "Total",
        table: true,
        numeric: true,
        render: row => row.total_liquidacion == null ? '—' : moneda.format(Number(row.total_liquidacion))
    },
    {
        "key": "estado",
        "label": "Estado",
        table: true
    }
];
