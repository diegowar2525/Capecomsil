export const filters = [
    {
        name: 'estado', field: 'estado_grupo', label: 'Estado', type: 'select', options: [
            { value: 'Activos', label: 'Activos' }, { value: 'Inactivos', label: 'Inactivos' }, { value: 'Mixto', label: 'Mixto' }
        ]
    },
    { name: 'nombre_origen', label: 'Origen de ida', type: 'select' },
    { name: 'nombre_destino', label: 'Destino de ida', type: 'select' },
    { name: 'modalidad', label: 'Sentidos', type: 'select' },
    { name: 'observaciones', label: 'Observación de ida o vuelta', type: 'text' },
    { name: 'kilometros_min', label: 'Km totales desde', type: 'number', field: 'kilometros_totales', operator: 'min' },
    { name: 'kilometros_max', label: 'Km totales hasta', type: 'number', field: 'kilometros_totales', operator: 'max' }
];
