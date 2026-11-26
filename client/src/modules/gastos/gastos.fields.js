export const fields = [
    {
        "name": "fecha",
        "label": "Fecha del desembolso",
        "type": "date",
        "required": true
    },
    {
        "name": "id_tipo_gasto",
        "label": "Tipo de gasto adicional",
        "type": "select",
        "source": "id_tipo_gasto",
        "required": true,
        "maxLength": 100
    },
    {
        "name": "monto",
        "label": "Monto desembolsado",
        "type": "number",
        "required": true,
        "min": 0.01,
        "step": 0.01
    },
    {
        "name": "id_vehiculo",
        "label": "Vehículo",
        "type": "select",
        "required": false,
        "source": "id_vehiculo"
    },
    {
        "name": "id_proveedor",
        "label": "Proveedor",
        "type": "select",
        "required": false,
        "source": "id_proveedor"
    },
    {
        "name": "numero_comprobante",
        "label": "Comprobante",
        "type": "text",
        "required": false,
        "maxLength": 100
    },
    {
        "name": "descripcion",
        "label": "Descripción",
        "type": "textarea",
        "required": false
    },
    {
        "name": "observacion",
        "label": "Observación",
        "type": "textarea",
        "required": false
    }
];
