const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
export const columns = [
    {
        "key": "importe_diario",
        "label": "Importe diario",
        table: true,
        numeric: true,
        render: row => row.importe_diario == null ? '—' : moneda.format(Number(row.importe_diario))
    },
    {
        "key": "fecha_inicio",
        "label": "Desde",
        table: true
    },
    {
        "key": "fecha_fin",
        "label": "Hasta",
        table: true
    },
    {
        "key": "id_configuracion_viatico",
        "label": "Código",
        table: false
    }
];
