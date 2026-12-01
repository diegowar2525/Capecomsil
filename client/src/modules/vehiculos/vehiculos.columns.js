export const columns = [
    {
        "key": "placa",
        "label": "Placa",
        table: true
    },
    {
        "key": "imagen_url", "label": "Foto", "type": "image", "labelKey": "placa",
        table: true
    },
    { key: 'chofer_habitual', label: 'Chofer habitual', table: true },
    { key: 'capacidad_combustible', label: 'Capacidad de combustible del motor (gal)', table: false },
    {
        "key": "marca",
        "label": "Marca",
        table: true
    },
    {
        "key": "modelo",
        "label": "Modelo",
        table: true
    },
    {
        "key": "capacidad_transporte",
        "label": "Capacidad de transporte (gal)",
        table: true
    },
    {
        "key": "anio",
        "label": "Año",
        table: true
    },
    {
        "key": "estado",
        "label": "Estado",
        table: true
    },
    {
        "key": "id_vehiculo",
        "label": "ID",
        table: false
    },
    {
        "key": "kilometraje_base",
        "label": "Kilometraje base",
        table: false
    },
    {
        "key": "fecha_inicio_control_km",
        "label": "Inicio del control de km",
        table: false
    }
];
