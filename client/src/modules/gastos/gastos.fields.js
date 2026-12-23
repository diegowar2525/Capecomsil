export const fields = [
    { name: 'recibo_mechita', label: 'Recibo de Mechita · incluir en la factura mensual', type: 'checkbox' },
    { name: 'id_categoria_gasto', label: 'Categoría', type: 'select', source: 'id_categoria_gasto' },
    {
        "name": "fecha",
        "label": "Fecha del desembolso",
        "type": "date",
        "required": true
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
        "label": "Comprobante o número de recibo",
        requiredWhen: { field: 'recibo_mechita', value: true },
        "type": "text",
        "required": false,
        "maxLength": 100
    },
    {
        "name": "descripcion",
        "label": "Descripción",
        "type": "textarea",
        "required": true
    },
    {
        "name": "observacion",
        "label": "Observación",
        "type": "textarea",
        "required": false
    }
];
