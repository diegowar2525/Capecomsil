export const fields = [
    {
        "name": "id_trayecto",
        "label": "Trayecto",
        "type": "select",
        "required": true,
        "source": "id_trayecto",
        "searchable": true
    },
    {
        "name": "importe",
        "label": "Importe",
        "type": "number",
        "required": true,
        "min": 0,
        "step": 0.01
    },
    {
        "name": "observacion",
        "label": "Observación",
        "type": "textarea",
        "required": false
    }
];
