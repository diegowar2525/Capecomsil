export const accionesRecepciones = [
    {
        "id": "receipts",
        "label": "Consultar recepciones",
        "readOnly": true,
        "columns": [],
        "tables": [
            {
                "name": "recepciones",
                "label": "Recepciones",
                "columns": [
                    {
                        "key": "id_recepcion_compra",
                        "label": "Código"
                    },
                    {
                        "key": "fecha_recepcion",
                        "label": "Fecha"
                    },
                    {
                        "key": "numero_comprobante",
                        "label": "Comprobante"
                    },
                    {
                        "key": "estado",
                        "label": "Estado"
                    }
                ]
            }
        ]
    },
    {
        "id": "pending",
        "label": "Pendientes de recepción",
        "readOnly": true,
        "columns": [],
        "tables": [
            {
                "name": "pendientes",
                "label": "Pendientes",
                "columns": [
                    {
                        "key": "id_detalle_factura_proveedor",
                        "label": "Detalle"
                    },
                    {
                        "key": "descripcion",
                        "label": "Descripción"
                    },
                    {
                        "key": "cantidad_facturada",
                        "label": "Facturado"
                    },
                    {
                        "key": "cantidad_recibida",
                        "label": "Recibido"
                    },
                    {
                        "key": "pendiente_recibir",
                        "label": "Pendiente"
                    }
                ]
            }
        ]
    },
    {
        "id": "receive",
        icon: 'plus',
        placement: 'row',
        panel: true,
        initial: registro => ({ numero_factura: registro.numero_factura }),
        "label": "Registrar recepción",
        "fields": [
            {
                "name": "fecha_recepcion",
                "label": "Fecha",
                "type": "date",
                "required": true
            },
            {
                "name": "numero_comprobante",
                "label": "Comprobante",
                "type": "text",
                "required": false,
                "maxLength": 100
            },
            {
                "name": "observacion",
                "label": "Observación",
                "type": "textarea",
                "required": false
            },
            {
                "name": "detalles",
                "label": "Productos recibidos",
                "type": "rows",
                "fields": [
                    {
                        "name": "id_detalle_factura_proveedor",
                        "label": "Detalle de factura",
                        "type": "select",
                        "required": true,
                        "source": "id_detalle_factura_proveedor"
                    },
                    {
                        "name": "cantidad_recibida",
                        "label": "Cantidad recibida",
                        "type": "number",
                        "required": true,
                        "min": 0.01,
                        "step": 0.01
                    },
                    {
                        "name": "observacion",
                        "label": "Observación",
                        "type": "textarea",
                        "required": false
                    }
                ],
                "minRows": 1
            }
        ],
        "states": [
            "REGISTRADA"
        ]
    }
];
