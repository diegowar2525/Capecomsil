import { RecepcionesFactura } from './RecepcionesFactura.jsx';
import { camposDocumentoHistorico } from '../../components/CatalogoConectado/documento-historico.fields.js';
import { filters } from './facturas-proveedores.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './facturas-proveedores.fields.js';
import { columns } from './facturas-proveedores.columns.js';
import { page } from './facturas-proveedores.config.js';
import { actions as declaredActions } from './facturas-proveedores.actions.js';
import { api } from './services/facturas-proveedores.api.js';
import { prepare } from './domain/facturas-proveedores.js';
import { useFacturasProveedores } from './hooks/useFacturasProveedores.js';
const permissions = {
    annul: 'compras.anular',
    finish: 'mantenimientos.finalizar',
    fulfill: 'mantenimientos.registrar_cumplimientos',
    payments: 'pagos_proveedor.consultar',
    receipts: 'recepciones.consultar',
    pending: 'recepciones.consultar',
    receive: 'recepciones.crear'
};
const actions = declaredActions.map((action) => ({
    ...action,
    ...(action.id === 'receipts' ? { tables: [{ name: 'recepciones', Component: RecepcionesFactura }] } : {}),
    permission: permissions[action.id] ?? action.permission
}));
const definition = {
    detailFields: row => [{name:'importe_final_sin_desglose',label:'Total final registrado sin desglose de impuestos'}, ...fields, ...(row.historico ? camposDocumentoHistorico : [])],
    filters,
    fields,
    columns,
    page,
    actions,
    api,
    prepare,
    rowKey: page.rowKey,
    permissionResource: 'compras'
};
export function FacturasProveedoresPage() {
    const id = new URLSearchParams(window.location.hash.split('?')[1]).get('detalle');
    const openOnLoad = /^[1-9][0-9]*$/.test(id ?? '') ? {action:'detail',id:Number(id)} : undefined;
    return <CatalogoConectado definition={{...definition,openOnLoad}} controller={useFacturasProveedores()} />;
}
