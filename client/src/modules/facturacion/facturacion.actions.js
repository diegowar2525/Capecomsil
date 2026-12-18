import { fields as cobroFields } from '../pagos/pagos.fields.js';
import { CobroForm } from '../pagos/components/CobroForm.jsx';
import { admiteAjuste } from '../facturas-proveedores/domain/ajuste-cierre.js';
export const actions = [
    {
        "id": "detail",
        "label": "Ver detalle",
        "readOnly": true,
        "tables": [
            { name: 'renglones', label: 'Renglones por período de servicio', columns: [
                { key: 'concepto', label: 'Concepto' }, { key: 'mes_desde', label: 'Desde' }, { key: 'mes_hasta', label: 'Hasta' },
                { key: 'id_liquidacion', label: 'Liquidación', render: row => row.id_liquidacion ?? 'Pendiente de conciliar' },
                { key: 'galones', label: 'Galones' }, { key: 'importe', label: 'Importe neto' }, { key: 'respaldo', label: 'Respaldo' }
            ] },
            { name: 'liquidaciones', label: 'Liquidaciones facturadas', rowKey: 'id_liquidacion', columns: [
                { key: 'id_liquidacion', label: 'Liquidación' }, { key: 'nombre_gasolinera', label: 'Gasolinera' },
                { key: 'periodo_inicio', label: 'Desde' }, { key: 'periodo_fin', label: 'Hasta' },
                { key: 'total_liquidacion', label: 'Neto' }
            ] },
            { name: 'recargos', label: 'Recargos facturados', columns: [{key:'concepto',label:'Concepto'},{key:'importe',label:'Importe'},{key:'id_viaje',label:'Viaje anulado'}] },
            {
                "name": "cobros",
                "label": "Historial de cobros",
                "rowKey": "id_pago",
                "columns": [
                    {
                        "key": "id_pago",
                        "label": "ID"
                    },
                    {
                        "key": "numero_factura",
                        "label": "Factura"
                    },
                    {
                        "key": "nombre_empresa",
                        "label": "Empresa"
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
            },
            {
                "name": "entregas",
                "label": "Entregas facturadas",
                "rowKey": "id_detalle_liquidacion",
                "columns": [
                    {
                        "key": "id_detalle_viaje",
                        "label": "Entrega"
                    },
                    {
                        "key": "galones",
                        "label": "Galones"
                    },
                    {
                        "key": "tarifa_aplicada",
                        "label": "Tarifa"
                    },
                    {
                        "key": "valor_transporte",
                        "label": "Importe"
                    }
                ]
            }
        ]
    },
    {
        "id": "annul",
        "label": "Anular",
        "states": [
            "REGISTRADA"
        ],
        "fields": [
            {
                "name": "motivo",
                "label": "Motivo de anulación",
                "type": "textarea",
                "required": true,
                "maxLength": 150
            }
        ],
        "message": "Solo puede anularse si no tiene cobros vigentes. Esto registra la anulación interna; gestione también el documento en el sistema emisor."
    },
    {
        id: 'collect',
        label: 'Registrar cobro',
        icon: 'plus',
        placement: 'row',
        states: ['REGISTRADA'],
        permission: 'cobros_cliente.crear',
        available: row => Number(row.saldo) > 0,
        Form: CobroForm,
        fields: cobroFields.filter(field => field.name !== 'id_factura')
    },
    {
        id: 'ajuste-cierre',
        label: 'Cerrar por ajuste',
        icon: 'ajuste',
        permission: 'cobros_cliente.crear',
        placement: 'detail',
        ocultarSiDeshabilitada: true,
        states: ['REGISTRADA'],
        available: row => admiteAjuste(row?.valor_neto, row?.saldo),
        message: 'Confirma el cierre del saldo pendiente e indica el motivo. El ajuste queda separado de los cobros.',
        submitLabel: 'Confirmar ajuste',
        fields: [{ name: 'motivo', label: 'Motivo del ajuste', type: 'textarea', required: true, maxLength: 150 }]
    }
];
