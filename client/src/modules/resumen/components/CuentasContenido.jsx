import { PanelInforme } from '../../../components/PanelInforme/PanelInforme.jsx';
import { TablaInforme } from '../../../components/TablaInforme/TablaInforme.jsx';
import { KpisResumen } from './KpisResumen.jsx';
import { ingresoVisual, pendienteVisual } from '../../../domain/importeVisual.js';
import { dinero } from '../../../domain/dinero.js';
import { mostrarFecha, mostrarPeriodoMensual } from '../../../domain/fechas.js';
import { sumarImportes } from '../domain/resumen.js';

const ordenar = new Intl.Collator('es-EC', { numeric: true });
const fecha = valor => valor
    ? <time className="resumen-factura-emision" dateTime={valor}>{mostrarFecha(valor)}</time>
    : '—';
const importeMorado = valor => valor == null ? '—' : (
    <span className={`importe-visual importe-visual--${Number(valor) ? 'morado' : 'neutro'}`}>{dinero(valor)}</span>
);

const columnasFacturas = [
    { key: 'empresa', label: 'Empresa' },
    { key: 'mes_servicio_desde', label: 'Período del servicio',
        format: (desde, fila) => mostrarPeriodoMensual(desde, fila.mes_servicio_hasta) || '—' },
    { key: 'numero_factura', label: 'N.º factura' },
    { key: 'fecha_emision', label: 'Emisión', format: fecha },
    { key: 'fecha_vencimiento', label: 'Vencimiento', format: fecha },
    { key: 'valor_factura', label: 'Valor factura', numeric: true, format: ingresoVisual },
    { key: 'retencion', label: 'Retención', numeric: true, format: importeMorado },
    { key: 'valor_neto', label: 'Neto cobrable', numeric: true, format: ingresoVisual },
    { key: 'cobrado', label: 'Cobrado', numeric: true, format: ingresoVisual },
    { key: 'ajuste', label: 'Ajuste de cierre', numeric: true, format: importeMorado },
    { key: 'saldo', label: 'Pendiente', numeric: true, format: (valor, fila) => <>
        {pendienteVisual(valor)}
        {fila.vencida && Number(valor) > 0 && <span className="resumen-factura-nota">Vencida</span>}
    </> },
    { key: 'fecha_ultimo_cobro', label: 'Último cobro', format: fecha }
];

const gruposFacturas = [
    { label: 'Servicio', span: 2, tone: 'actividad' },
    { label: 'Factura', span: 5, tone: 'operacion' },
    { label: 'Cobros y saldos', span: 5, tone: 'saldos' }
];

export function CuentasContenido({ data, periodo }) {
    const saldosAFavor = data.saldos_a_favor ?? [];
    const facturas = data.clientes.flatMap(cliente =>
        cliente.facturas.map(factura => ({ ...factura, empresa: cliente.empresa }))
    ).sort((a, b) => ordenar.compare(a.numero_factura, b.numero_factura) || ordenar.compare(a.empresa, b.empresa));
    const totales = sumarImportes(facturas, ['valor_factura', 'retencion', 'valor_neto', 'cobrado', 'ajuste', 'saldo']);
    return <>
        {periodo && <h2 className="resumen-mes-titulo">{periodo}</h2>}
        <KpisResumen items={[
            ['Total por cobrar', pendienteVisual(data.total_pendiente)], ['Saldo vencido', pendienteVisual(data.total_vencido)],
            ['Facturas pendientes', data.cantidad_facturas], ['Empresas con deuda', data.cantidad_clientes]
        ]} />
        <PanelInforme title="Cobros y saldos por factura" className="resumen-facturacion resumen-cuentas">
            <TablaInforme columns={columnasFacturas} groups={gruposFacturas} rows={facturas} totals={totales}
                empty="No hay facturas vigentes para los filtros seleccionados." />
        </PanelInforme>
        {saldosAFavor.length > 0 && <PanelInforme title="Saldos a favor de clientes">
            <TablaInforme columns={[
                { key: 'empresa', label: 'Empresa' },
                { key: 'importe', label: 'Saldo a favor', numeric: true, format: ingresoVisual }
            ]} rows={saldosAFavor} />
        </PanelInforme>}
    </>;
}
