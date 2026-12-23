import { accionesRecepciones } from './recepciones.actions.js';
import { admiteAjuste } from './domain/ajuste-cierre.js';
import { fields as camposPago } from '../pagos-proveedores/pagos-proveedores.fields.js';

export const actions = [
    {
        "id": "detail",
        "label": "Ver detalle",
        "readOnly": true,
        "tables": [
            {name:'costos',label:'Costos asociados',columns:[
                {key:'concepto',label:'Concepto'},{key:'id_viaje',label:'Viaje'},
                {key:'chofer',label:'Chofer'},{key:'fecha_viatico',label:'Día del viático'},
                {key:'estimado',label:'Estimado'},{key:'importe_real',label:'Real'},{key:'estado',label:'Registro'}
            ]},
            {
                "name": "detalles",
                "label": "Detalle de la factura",
                "columns": [
                    {
                        "key": "descripcion",
                        "label": "Descripción"
                    },
                    {
                        "key": "cantidad",
                        "label": "Cantidad"
                    },
                    {
                        "key": "precio_unitario",
                        "label": "Precio"
                    },
                    {
                        "key": "porcentaje_impuesto",
                        "label": "Impuesto",
                        render: row => row.importe_final_sin_desglose ? 'Incluido, sin desglose' : row.porcentaje_impuesto
                    }
                ]
            }
        ]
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
            "REGISTRADA"
        ],
        "message": "La anulación conserva el registro y requiere un motivo."
    },
    {
        "id": "payments",
        "label": "Consultar pagos",
        "readOnly": true,
        "columns": [],
        "tables": [
            {
                "name": "pagos",
                "label": "Pagos",
                "columns": [
                    {
                        "key": "id_pago_proveedor",
                        "label": "Código"
                    },
                    {
                        "key": "id_factura_proveedor",
                        "label": "Factura"
                    },
                    {
                        "key": "fecha_pago",
                        "label": "Fecha"
                    },
                    {
                        "key": "monto",
                        "label": "Monto"
                    },
                    {
                        "key": "forma_pago",
                        "label": "Forma de pago"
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
        id: 'ajuste-cierre',
        label: 'Cerrar por ajuste',
        icon: 'ajuste',
        permission: 'pagos_proveedor.crear',
        placement: 'detail',
        ocultarSiDeshabilitada: true,
        states: ['REGISTRADA'],
        available: row => admiteAjuste(row?.total, row?.saldo_pendiente),
        message: 'Confirma el cierre del saldo pendiente e indica el motivo. El ajuste queda separado de los pagos.',
        submitLabel: 'Confirmar ajuste',
        fields: [{ name: 'motivo', label: 'Motivo del ajuste', type: 'textarea', required: true, maxLength: 150 }]
    },
    {
        id: 'pay',
        label: 'Registrar pago',
        icon: 'plus',
        placement: 'row',
        permission: 'pagos_proveedor.crear',
        states: ['REGISTRADA'],
        available: row => Number(row?.saldo_pendiente) > 0,
        fields: camposPago.filter(field => field.name !== 'id_factura_proveedor'),
        submitLabel: 'Registrar pago'
    },
    ...accionesRecepciones
];
