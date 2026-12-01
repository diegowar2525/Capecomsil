import { fields } from './inventario.fields.js';
export const actions = [
    { id: 'detail', label: 'Ver detalle', readOnly: true, permission: 'inventario.consultar' },
    { id: 'adjust', label: 'Registrar ajuste', icon: 'plus', placement: 'row', panel: true,
      permission: 'inventario.ajustar', fields: fields.filter(field => field.name !== 'id_producto') }
];
