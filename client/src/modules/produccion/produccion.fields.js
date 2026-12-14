import { camposPeriodo } from '../../domain/campos-periodo.js';
export const fields = [
    ...camposPeriodo,
    { name: 'id_vehiculo', label: 'Vehículo', type: 'select', source: 'id_vehiculo' },
    { name: 'id_terminal', label: 'Terminal', type: 'select', source: 'id_terminal' }
];
