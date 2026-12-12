export const fields = [
    { name: 'fecha_inicio_trabajo', label: 'Inicio del primer período', type: 'date', required: true },
    { name: 'fecha_fin_trabajo', label: 'Fin del primer período', type: 'date' },
    {
        name: 'periodos_adicionales',
        label: 'Período de trabajo adicional',
        type: 'rows',
        fields: [
            { name: 'fecha_inicio', label: 'Fecha de inicio', type: 'date', required: true },
            { name: 'fecha_fin', label: 'Último día trabajado', type: 'date' }
        ]
    },
    {
        "name": "nombre",
        "placeholder": "Ej.: Ana Pérez",
        "label": "Nombre",
        "required": true
    },
    {
        "name": "cedula",
        "label": "Cédula",
        "required": false
    },
    {
        "name": "telefono",
        "label": "Teléfono",
        "required": false,
        "type": "tel"
    },
    {
        "name": "tipo_remuneracion",
        "label": "Tipo de remuneración",
        "required": true,
        "type": "select",
        "options": [
            {
                "value": "DIARIO_FIJO",
                "label": "Diario fijo"
            },
            {
                "value": "DIA_TRABAJADO",
                "label": "Día trabajado"
            }
        ]
    },
    {
        "name": "imagen_url",
        "label": "URL de imagen",
        "required": false,
        "type": "url"
    },
    {
        "name": "estado",
        "label": "Activo",
        "required": false,
        "type": "checkbox",
        "defaultChecked": true
    }
];
