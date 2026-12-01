import { MovimientosProducto } from './MovimientosProducto.jsx';
import { filters } from './inventario.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './inventario.fields.js';
import { columns } from './inventario.columns.js';
import { page } from './inventario.config.js';
import { actions as declaredActions } from './inventario.actions.js';
import { api } from './services/inventario.api.js';
import { prepare } from './domain/inventario.js';
import { useInventario } from './hooks/useInventario.js';
const actions = declaredActions;
const definition = {
    filters,
    initialFilters: { situacion_stock: 'CON_EXISTENCIAS' },
    detailFields: [],
    renderDetailFooter: ({ registro, onSaved, onBusy }) => <MovimientosProducto onBusy={onBusy} onSaved={onSaved} id={registro.id_producto} />, 
    fields,
    columns,
    page,
    actions,
    api,
    prepare,
    rowKey: page.rowKey,
    permissionResource: 'inventario',
    createPermission: 'inventario.ajustar'
};
export function InventarioPage() {
    const controller = useInventario();
    const data = controller.data.map(row => ({ ...row, situacion_stock: Number(row.stock_actual) === 0 ? 'SIN_STOCK' : Number(row.stock_actual) < Number(row.stock_minimo) ? 'BAJO' : 'SUFICIENTE' }));
    return <CatalogoConectado definition={definition} controller={{ ...controller, data }} />;
}
