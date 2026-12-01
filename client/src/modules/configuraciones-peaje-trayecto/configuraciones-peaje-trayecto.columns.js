const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
export const columns = [
    {
        "key": "nombre_trayecto",
        "label": "Trayecto",
        table: true
    },
    {
        "key": "importe",
        "label": "Importe",
        table: true,
        numeric: true,
        render: row => row.importe == null ? '—' : moneda.format(Number(row.importe))
    },
    {
        "key": "fecha_inicio",
        "label": "Desde",
        table: true,
        render: row => row.vigente_desde?.slice(0, 19) || row.fecha_inicio
    },
    {
        "key": "fecha_fin",
        "label": "Hasta",
        table: true,
        render: row => row.vigente_hasta?.slice(0, 19) || row.fecha_fin || 'Indefinida'
    },
    {
        "key": "id_configuracion_peaje_trayecto",
        "label": "Código",
        table: false
    }
];
