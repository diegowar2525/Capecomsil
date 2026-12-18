export const filters = [
    { name: 'facturada', label: 'Facturación', type: 'select', options: [
        { value: 'true', label: 'Facturada' }, { value: 'false', label: 'Sin factura' }
    ] },
    {
        "name": "id_gasolinera",
        "label": "Gasolinera",
        "type": "select",
        "required": false,
        "labelKey": "nombre_gasolinera"
    },
    {
        "name": "periodo_desde", "field": "periodo_fin", "operator": "from",
        "label": "Desde el mes",
        "type": "month",
        "required": false
    },
    {
        "name": "periodo_hasta", "field": "periodo_inicio", "operator": "to",
        "label": "Hasta el mes",
        "type": "month",
        "required": false
    },
    {
        "name": "estado",
        "label": "Estado",
        "type": "select",
        "required": false,
        "options": [
            {
                "value": "BORRADOR",
                "label": "Borrador"
            },
            {
                "value": "PREPARADA",
                "label": "Preparada"
            },
            {
                "value": "CONFIRMADA",
                "label": "Confirmada"
            },
            {
                "value": "ANULADA",
                "label": "Anulada"
            }
        ]
    }
];
