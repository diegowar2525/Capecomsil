const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
export const columns = [
    {
        "key": "id_viaje",
        "label": "N° Viaje",
        table: true
    },
    {
        "key": "fecha_inicio",
        "label": "Fecha",
        table: true
    },
    {
        "key": "placa",
        "label": "Vehículo",
        table: true
    },
    {
        "key": "nombre_chofer",
        "label": "Chofer",
        table: true
    },
    {
        "key": "total_galones",
        "label": "Galones",
        table: true
    },
    {
        "key": "valor_transporte",
        "label": "Valor del transporte",
        table: true,
        numeric: true,
        render: row => row.valor_transporte == null ? '—' : moneda.format(Number(row.valor_transporte))
    },
    {
        "key": "estado",
        "label": "Estado",
        table: true
    },
    {
        "key": "kilometros_recorridos",
        "label": "Kilómetros recorridos",
        table: false
    }
];
