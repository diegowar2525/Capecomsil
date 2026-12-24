import { resumirRecorrido } from './domain/resumen-recorrido.js';
import { dinero } from '../../domain/dinero.js';

const galones = new Intl.NumberFormat('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const estadosLiquidacion = { CONFIRMADA: 'Liquidada', BORRADOR: 'Borrador', PREPARADA: 'Preparada', NO_APLICA: 'No aplica' };

export const actions = [
    {
        "id": "detail",
        "label": "Ver detalle",
        "readOnly": true,
        "tables": [
            {
                "name": "detalles",
                "label": "Entregas",
                rowKey: 'id_detalle_viaje',
                transform: (rows, viaje) => viaje.estado === 'ANULADO'
                    ? rows.map(row => ({ ...row, estado_liquidacion: 'NO_APLICA' }))
                    : rows,
                totals: viaje => viaje.detalles?.length ? {
                    galones: viaje.total_galones,
                    valor_transporte: viaje.valor_transporte
                } : null,
                "columns": [
                    {
                        "key": "id_detalle_viaje",
                        "label": "Entrega"
                    },
                    {
                        "key": "nombre_gasolinera",
                        "label": "Gasolinera"
                    },
                    {
                        "key": "nombre_producto_transportado",
                        "label": "Combustible"
                    },
                    {
                        "key": "galones",
                        "label": "Galones",
                        render: row => galones.format(row.galones)
                    },
                    {
                        "key": "tarifa_aplicada",
                        "label": "Tarifa"
                    },
                    {
                        "key": "valor_transporte",
                        "label": "Importe",
                        render: row => dinero(row.valor_transporte)
                    },
                    {
                        key: 'estado_liquidacion',
                        label: 'Liquidación',
                        render: row => estadosLiquidacion[row.estado_liquidacion] ?? 'Pendiente'
                    }
                ]
            },
            {
                "name": "tramos",
                "label": "Recorrido",
                transform: resumirRecorrido,
                "columns": [
                    { "key": "recorrido", "label": "Recorrido" },
                    { "key": "kilometros", "label": "Kilómetros totales" }
                ]
            },
            {
                "name": "costos",
                "label": "Costos",
                "columns": [
                    {
                        "key": "tipo_costo",
                        "label": "Tipo"
                    },
                    {
                        "key": "valor",
                        "label": "Valor"
                    }
                ]
            }
        ]
    },
    {
        "id": "edit",
        "label": "Editar viaje",
        "useFields": true,
        "states": [
            "REGISTRADO"
        ]
    },
    {
        "id": "annul",
        "label": "Anular",
        "fields": [
            {
                "name": "conservar_costos",
                "label": "Conservar costos incurridos (desmarcar si no se generaron costos)",
                "type": "checkbox",
                "defaultChecked": true
            },
            {
                "name": "kilometraje_efectivo",
                "label": "Kilómetros efectivamente recorridos (vacío: combustible pendiente de estimación)",
                "type": "number",
                "min": 0,
                "step": "0.01"
            },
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
        ]
    },
    {
        "id": "costosAnulacion",
        "label": "Corregir costos de anulación",
        "fields": [
            {
                "name": "conservar_costos",
                "label": "Conservar costos incurridos (desmarcar si no se generaron costos)",
                "type": "checkbox",
                "defaultChecked": true
            },
            {
                "name": "kilometraje_efectivo",
                "label": "Kilómetros efectivamente recorridos (vacío: combustible pendiente de estimación)",
                "type": "number",
                "min": 0,
                "step": "0.01"
            },
            {
                "name": "motivo",
                "label": "Motivo",
                "type": "textarea",
                "required": true,
                "maxLength": 150
            }
        ],
        "states": [
            "ANULADO"
        ]
    },
    {
        "id": "history",
        "label": "Historial",
        "readOnly": true,
        "columns": [],
        "tables": [
            {
                "name": "historial",
                "label": "Modificaciones",
                "columns": [
                    {
                        "key": "fecha",
                        "label": "Fecha"
                    },
                    {
                        "key": "id_actor",
                        "label": "Usuario"
                    },
                    {
                        "key": "motivo",
                        "label": "Motivo"
                    },
                    {
                        "key": "version_anterior",
                        "label": "Versión anterior"
                    },
                    {
                        "key": "version_nueva",
                        "label": "Nueva versión"
                    }
                ]
            }
        ]
    }
];
