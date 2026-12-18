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
    }
];
