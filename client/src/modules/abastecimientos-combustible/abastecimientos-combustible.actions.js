export const actions = [
    {
        "id": "detail",
        "label": "Ver detalle",
        "readOnly": true
    },
    {
        "id": "edit",
        "label": "Editar abastecimiento",
        "states": ["REGISTRADO"],
        "initial": registro => ({ ...registro }),
        "fields": [],
        "message": "Se actualizará el abastecimiento y su factura o recibo vinculados. El tipo de documento se conserva; los pagos registrados no se duplican."
    },
    {
        "id": "annul",
        "label": "Anular",
        "fields": [
            {
                "name": "motivo",
                "label": "Motivo",
                "type": "textarea",
                "required": true,
                "maxLength": 150
            }
        ],
        "states": [
            "REGISTRADO"
        ],
        "message": "La anulación conserva el registro y requiere un motivo."
    }
];
