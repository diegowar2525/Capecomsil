export const fields = [
    { name: 'nombre', label: 'Razón social', placeholder: 'Ej.: MAXFUEL S.A.', required: true, maxLength: 150 },
    { name: 'ruc', label: 'RUC', placeholder: 'Ej.: 0991234567001', required: false, maxLength: 13 },
    { name: 'representante_legal', label: 'Representante legal', maxLength: 150 },
    { name: 'estado', label: 'Activo', type: 'checkbox', defaultChecked: true }
];
