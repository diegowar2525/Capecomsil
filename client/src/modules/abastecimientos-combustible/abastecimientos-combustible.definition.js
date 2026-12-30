import { filters } from './abastecimientos-combustible.filters.js';
import { fields } from './abastecimientos-combustible.fields.js';
import { columns } from './abastecimientos-combustible.columns.js';
import { page } from './abastecimientos-combustible.config.js';
import { actions as declaredActions } from './abastecimientos-combustible.actions.js';
import { api } from './services/abastecimientos-combustible.api.js';
import { prepare } from './domain/abastecimientos-combustible.js';

const permissions = {
    edit: 'abastecimientos.crear',
    annul: 'abastecimientos.anular',
    finish: 'mantenimientos.finalizar',
    fulfill: 'mantenimientos.registrar_cumplimientos',
    payments: 'pagos_proveedor.consultar',
    receipts: 'recepciones.consultar',
    pending: 'recepciones.consultar',
    receive: 'recepciones.crear'
};

const actions = declaredActions.map((action) => ({
    ...action,
    ...(action.id === 'edit' ? {
        fields: fields.filter(field => !['recibo_mechita', 'pagado', 'forma_pago', 'comprobante_pago', 'numero_cheque', 'fecha_pago'].includes(field.name))
    } : {}),
    permission: permissions[action.id] ?? action.permission
}));

export const definition = {
    filters,
    fields,
    columns,
    page,
    actions,
    api,
    prepare,
    formMessage: 'La edición conserva el documento vinculado y no vuelve a generar pagos. El proveedor debe seguir siendo del mismo tipo (Mechita o factura de proveedor).',
    rowKey: page.rowKey,
    permissionResource: 'abastecimientos'
};
