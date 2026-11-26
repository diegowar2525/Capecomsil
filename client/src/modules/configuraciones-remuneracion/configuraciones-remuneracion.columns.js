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
        "key": "adicional_dia_especial",
        "label": "Adicional por día especial",
        table: true,
        numeric: true,
        render: row => row.adicional_dia_especial == null ? '—' : moneda.format(Number(row.adicional_dia_especial))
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
        "key": "id_configuracion_remuneracion",
        "label": "Código",
        table: false
    }
];
