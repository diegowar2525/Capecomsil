const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
export const columns = [
    {
        "key": "placa",
        "label": "Vehículo",
        table: true
    },
    {
        "key": "fecha_hora",
        "label": "Fecha",
        table: true
    },
    {
        "key": "galones",
        "label": "Galones",
        table: true
    },
    { key: "monto", label: "Total (IVA incluido)",
        table: true,
        numeric: true,
        render: row => row.monto == null ? '—' : moneda.format(Number(row.monto))
    },
    {
        "key": "tanque_lleno",
        "label": "Tanque lleno",
        table: true
    },
    {
        "key": "estado",
        "label": "Estado",
        table: true
    },
    {
        "key": "id_abastecimiento_combustible",
        "label": "Código",
        table: false
    }
];
