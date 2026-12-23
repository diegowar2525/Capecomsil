import { resumirTrabajo } from './domain/historial.js';
export const actions = [
    { id: 'annulPayment', label: 'Anular pago directo', permission: 'gastos.anular', states: ['REGISTRADO'],
        available: row => !row.id_recibo_mechita && !row.pago_directo_automatico && !row.id_factura_proveedor,
        fields: [
            { name: 'id_pago_mantenimiento', label: 'Pago directo', type: 'select', source: 'pagos_directos', required: true },
            { name: 'motivo', label: 'Motivo', type: 'textarea', required: true, maxLength: 150 }
        ] },
    { id: 'edit', label: 'Editar', available: row => !row.id_recibo_mechita, states: ['REGISTRADO'] },
    {
        id: 'history', label: 'Historial de cambios', readOnly: true, tables: [{
            name: 'historial', label: 'Modificaciones', rowKey: 'id_historial', columns: [
                { key: 'fecha', label: 'Fecha', type: 'datetime' }, { key: 'nombre_actor', label: 'Usuario' }, { key: 'version_nueva', label: 'Versión' },
                { key: 'anterior', label: 'Antes', render: row => resumirTrabajo(row.anterior) },
                { key: 'posterior', label: 'Después', render: row => resumirTrabajo(row.posterior) }]
        }]
    },
    {
        id: 'pay', label: 'Registrar pago al taller', states: ['REGISTRADO'], available: row => !row.id_recibo_mechita && !row.pago_directo_automatico && !row.id_factura_proveedor, fields: [
            { name: 'fecha', label: 'Fecha del pago', type: 'date', required: true },
            { name: 'monto', label: 'Monto pagado', type: 'number', required: true, min: 0.01, step: 0.01 },
            { name: 'numero_comprobante', label: 'Comprobante (opcional)', maxLength: 100 },
            { name: 'observacion', label: 'Observación (opcional)', type: 'textarea' }]
    },
    {
        "id": "detail",
        "label": "Ver detalle",
        "readOnly": true,
        "tables": [{ name: "cumplimientos", label: "Planes cumplidos por este trabajo", rowKey: "id_cumplimiento_plan_mantenimiento", columns: [{ key: "nombre_plan", label: "Plan realizado" }, { key: "kilometraje_aplicado", label: "Kilometraje del cumplimiento" }] },
        { name: "pagos", label: "Desembolsos al taller", rowKey: "clave", columns: [{ key: "fecha", label: "Fecha" }, { key: "monto", label: "Pagado" }, { key: "id_pago_proveedor", label: "Pago de proveedor" }, { key: "estado", label: "Estado" }] },
        {
            "name": "detalles",
            "label": "Materiales",
            "columns": [
                {
                    "key": "id_producto",
                    "label": "Producto"
                },
                {
                    "key": "descripcion_producto",
                    "label": "Descripción"
                },
                {
                    "key": "cantidad",
                    "label": "Cantidad"
                }
            ]
        }
        ]
    },
    {
        "id": "fulfill", available: row => row?.clase === "PREVENTIVO",
        "label": "Vincular un plan",
        "fields": [
            {
                "name": "planes_cumplidos",
                "label": "Planes cumplidos",
                "type": "select",
                "required": true,
                "source": "planes_cumplidos",
                "multiple": true
            }
        ],
        "states": [
            "REGISTRADO"
        ],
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
