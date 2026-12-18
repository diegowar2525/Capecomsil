import { GastoForm } from './components/GastoForm.jsx';
import { filters, filtroCategoria } from './gastos.filters.js';
import { opcionesFiltro } from '../../domain/catalogoFiltros.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './gastos.fields.js';
import { columns } from './gastos.columns.js';
import { page } from './gastos.config.js';
import { actions as declaredActions } from './gastos.actions.js';
import { api } from './services/gastos.api.js';
import { prepare, detailFields } from './domain/gastos.js';
import { useGastos } from './hooks/useGastos.js';
const permissions = {
    annul: 'gastos.anular',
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
const definition = {
    detailFields,
    renderForm: (props) => <GastoForm {...props} />,
    filters,
    fields,
    columns,
    page,
    actions,
    api,
    prepare,
    rowKey: page.rowKey,
    permissionResource: 'gastos'
};
export function GastosPage() {
    const controller = useGastos();
    const options = [...opcionesFiltro(filtroCategoria, controller.data), { value: 'sin-categoria', label: 'Sin categoría' }];
    const filtros = filters.map(filtro => filtro === filtroCategoria ? { ...filtro, options } : filtro);
    return <CatalogoConectado definition={{ ...definition, filters: filtros }} controller={controller} />;
}
