import { useEffect } from 'react';
import { dinero } from '../../domain/dinero.js';
import { useRouteHash } from '../../app/useLocation.js';
import { PageHeader } from '../../components/PageHeader/PageHeader.jsx';
import { useAuth } from '../auth/hooks/useAuth.js';
import { RegistroCheques } from '../pagos-proveedores/RegistroChequesPage.jsx';
import { RecepcionesFactura } from './RecepcionesFactura.jsx';
import { camposDocumentoHistorico } from '../../components/CatalogoConectado/documento-historico.fields.js';
import { filters } from './facturas-proveedores.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './facturas-proveedores.fields.js';
import { columns } from './facturas-proveedores.columns.js';
import { page } from './facturas-proveedores.config.js';
import { actions as declaredActions } from './facturas-proveedores.actions.js';
import { api } from './services/facturas-proveedores.api.js';
import { FacturaForm, camposCompra, prepararCompra } from './FacturaForm.jsx';
import { useFacturasProveedores } from './hooks/useFacturasProveedores.js';
const permissions = {
    annul: 'compras.anular',
    finish: 'mantenimientos.finalizar',
    fulfill: 'mantenimientos.registrar_cumplimientos',
    payments: 'pagos_proveedor.consultar',
    receipts: 'recepciones.consultar',
    pending: 'recepciones.consultar'
};
const actions = declaredActions.map((action) => ({
    ...action,
    ...(action.id === 'receipts' ? { tables: [{ name: 'recepciones', Component: RecepcionesFactura }] } : {}),
    permission: permissions[action.id] ?? action.permission
}));
const definition = {
    detailFields: row => [{name:'importe_final_sin_desglose',label:'Total final registrado sin desglose de impuestos'}, {name:'categoria',label:'Categoría'}, {name:'descripcion_compra',label:'Descripción'},
        ...(row.periodo_consumo ? [{name:'periodo_consumo',label:'Mes de consumo'}] : []),
        ...(row.periodo_sueldos ? [{name:'periodo_sueldos',label:'Mes de sueldos',renderDetail:r=>r.periodo_sueldos.slice(0,7)}] : []),
        ...(row.respaldo_prestamo ? [{name:'respaldo_prestamo',label:'Respaldo histórico'}] : []), ...fields.slice(1,4),
        ...(Number(row.aplicado_costos) > 0 ? [
            { name: 'aplicado_costos', label: 'Aplicado a viáticos y peajes', renderDetail: r => dinero(r.aplicado_costos) },
            { name: 'saldo_por_rendir', label: 'Saldo por rendir', renderDetail: r => dinero(r.saldo_por_rendir) }
        ] : []),
        ...(row.historico ? camposDocumentoHistorico : [])],
    filters,
    fields: camposCompra,
    renderForm: props => <FacturaForm {...props} />,
    columns,
    page,
    actions,
    api,
    successMessages: { pay: 'Pago registrado.' },
    prepare: prepararCompra,
    rowKey: page.rowKey,
    permissionResource: 'compras'
};
function ListadoFacturas({ id, pestanas }) {
    const openOnLoad = /^[1-9][0-9]*$/.test(id ?? '') ? {action:'detail',id:Number(id)} : undefined;
    const controller = useFacturasProveedores();
    return <CatalogoConectado definition={{ ...definition, openOnLoad, page: { ...page, tabs: pestanas } }}
        controller={controller} />;
}

export function FacturasProveedoresPage() {
    const hash = useRouteHash();
    const { permisos } = useAuth();
    const query = new URLSearchParams(hash.split('?')[1]);
    const puedeVerCalendario = permisos.includes('pagos_proveedor.consultar');
    const calendario = puedeVerCalendario && query.get('pestana') === 'calendario';
    const pestanas = puedeVerCalendario && (
        <nav className="selector-pestanas" aria-label="Vistas de facturas de proveedores">
            <a href="#/facturas-proveedores" aria-current={!calendario ? 'page' : undefined}>Facturas</a>
            <a href="#/facturas-proveedores?pestana=calendario" aria-current={calendario ? 'page' : undefined}>Calendario</a>
        </nav>
    );
    if (calendario) return <>
        <PageHeader title={page.title} subtitle={page.subtitle} tabs={pestanas} />
        <RegistroCheques />
    </>;
    return <ListadoFacturas key={hash} id={query.get('detalle')} pestanas={pestanas} />;
}

export function RedireccionRegistroCheques() {
    const hash = useRouteHash();
    useEffect(() => {
        const query = new URLSearchParams(hash.split('?')[1]);
        query.set('pestana', 'calendario');
        if (!query.has('vista') && !query.has('cheque')) query.set('vista', 'seguimiento');
        window.location.replace('#/facturas-proveedores?' + query);
    }, [hash]);
    return null;
}
