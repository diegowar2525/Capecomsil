import { configurarVigencias } from '../../domain/vigencias.js';
import { filters } from './configuraciones-peaje-trayecto.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './configuraciones-peaje-trayecto.fields.js';
import { columns } from './configuraciones-peaje-trayecto.columns.js';
import { page } from './configuraciones-peaje-trayecto.config.js';
import { actions as declaredActions } from './configuraciones-peaje-trayecto.actions.js';
import { api } from './services/configuraciones-peaje-trayecto.api.js';
import { prepare } from './domain/configuraciones-peaje-trayecto.js';
import { useConfiguracionesPeaje } from './hooks/useConfiguracionesPeaje.js';
const permissions = {
    annul: 'configuraciones.anular',
    finish: 'mantenimientos.finalizar',
    fulfill: 'mantenimientos.registrar_cumplimientos',
    payments: 'pagos_proveedor.consultar',
    receipts: 'recepciones.consultar',
    pending: 'recepciones.consultar',
    receive: 'recepciones.crear'
};
const actions = declaredActions.map((action) => ({
    ...action,
    permission: permissions[action.id] ?? action.permission
}));
const definition = configurarVigencias({
    filters,
    fields,
    columns,
    page: { ...page, title: 'Historial de peajes', subtitle: 'Consulta de vigencias. Configura los importes desde Trayectos.', actionLabel: undefined },
    actions: actions.filter(action => action.id === 'detail'),
    api,
    prepare,
    rowKey: page.rowKey,
    permissionResource: 'configuraciones'
});
export function ConfiguracionesPeajePage() {
    return <CatalogoConectado definition={definition} controller={useConfiguracionesPeaje()} />;
}
