import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { prepararCampos } from '../../domain/catalogo.js';
import { useCatalogo } from '../../hooks/useCatalogo.js';
import { requestJson } from '../../services/http.js';
import { columns as columnasFactura } from './facturas-proveedores.columns.js';
import { filters as filtrosFactura } from './facturas-proveedores.filters.js';
import { actions } from './facturas-proveedores.actions.js';
import { api as facturasApi } from './services/facturas-proveedores.api.js';
import { useAuth } from '../auth/hooks/useAuth.js';

const destinos = [
    { value: 'SUELDOS', label: 'Sueldos' },
    { value: 'OTROS', label: 'Otros préstamos' }
];
const campoDestino = { name: 'tipo_prestamo_mechita', label: 'Destino', type: 'select', options: destinos };
const fields = [
    { ...campoDestino, required: true },
    { name: 'mes_sueldos', label: 'Mes de sueldos', type: 'month', min: '1900-01', max: '2199-12',
        required: true, when: { field: 'tipo_prestamo_mechita', value: 'SUELDOS' } },
    { name: 'numero_factura', label: 'Número de factura o referencia', type: 'text', required: true, maxLength: 50 },
    { name: 'fecha_emision', label: 'Fecha del compromiso', type: 'date', required: true },
    { name: 'fecha_vencimiento', label: 'Vencimiento', type: 'date', unMesDespuesDe: 'fecha_emision' },
    { name: 'importe', label: 'Importe', type: 'number', numeric: { money: true }, min: 0.01, step: 0.01, required: true },
    { name: 'motivo', label: 'Motivo y respaldo', type: 'textarea', required: true, maxLength: 200 }
];
const rowKey = 'id_factura_proveedor';

function RegistrarPago({ registro }) {
    const { permisos } = useAuth();
    if (!permisos.includes('pagos_proveedor.crear') || registro.estado !== 'REGISTRADA' || Number(registro.saldo_pendiente) <= 0) return null;
    return <a className="btn btn-outline" href={`#/pagos-proveedores?factura=${registro.id_factura_proveedor}`}>Registrar pago</a>;
}
const api = {
    ...facturasApi,
    listar: async signal => (await facturasApi.listar(signal)).filter(row => row.tipo_prestamo_mechita),
    opciones: async () => ({}),
    crear: data => requestJson('/api/facturas-proveedor/prestamos-mechita', { method: 'POST', data })
};
const columns = [
    { key: 'tipo_prestamo_mechita', label: 'Destino', table: true,
        render: row => destinos.find(destino => destino.value === row.tipo_prestamo_mechita)?.label },
    ...columnasFactura.filter(col => ['numero_factura', 'fecha_emision', 'total', 'total_pagado', 'saldo_pendiente', 'estado_pago', 'estado'].includes(col.key))
        .map(col => col.key === 'numero_factura' ? { ...col, label: 'Referencia' } : col)
];
const definition = {
    page: { title: 'Préstamos a Mechita', subtitle: 'Cuentas por pagar a Mechita por sueldos y otros préstamos', actionLabel: 'Registrar préstamo' },
    fields,
    columns,
    detailFields: [
        { name: 'respaldo_prestamo', label: 'Motivo y respaldo' },
        { name: 'mes_sueldos', label: 'Mes de sueldos', render: row => row.mes_sueldos?.slice(0, 7) }
    ],
    renderDetailFooter: ({ registro }) => <RegistrarPago registro={registro} />,
    filters: [campoDestino, ...filtrosFactura.filter(filtro => filtro.name !== 'id_proveedor')],
    actions: actions.filter(action => ['detail', 'annul', 'payments'].includes(action.id))
        .map(action => ({ ...action, permission: { detail: 'compras.consultar', annul: 'compras.anular', payments: 'pagos_proveedor.consultar' }[action.id] })),
    api,
    prepare: values => prepararCampos(fields, values),
    rowKey,
    permissionResource: 'compras'
};

export function PrestamosMechitaPage() {
    return <CatalogoConectado definition={definition} controller={useCatalogo(api, rowKey)} />;
}
