export const fields = [
    { name: 'pagado_por', label: '¿Quién cubrió el gasto?', type: 'select', required: true, options: [
        { value: 'MECHITA', label: 'Financiado por Mechita' },
        { value: 'CAPECOMSIL', label: 'Pagado por Capecomsil' }
    ] },
    { name: 'recibo_mechita', label: 'Tengo recibo de Mechita', type: 'checkbox',
        when: { field: 'pagado_por', value: 'MECHITA' } },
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
