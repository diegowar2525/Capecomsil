import { RecibosMechita } from './RecibosMechita.jsx';
import { dinero } from '../../../domain/dinero.js';
import { importeFactura, ingresoVisual } from '../../../domain/importeVisual.js';
import { TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { columnasConceptos, ingresosPorEmpresa, ordenFactura, totalesFacturacionMensual, totalesFacturasCobrosMes, totalesPagosProveedores } from '../domain/resumen.js';

import { importeCierre } from '../domain/importe-cierre.js';
import { mostrarFecha, mostrarPeriodoMensual, nombreMes } from '../../../domain/fechas.js';
import { progresoFactura } from '../../pagos-proveedores/domain/progreso-factura.js';

const formatoGalones = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });
const fechaFactura = fecha => fecha
    ? <time className="resumen-factura-emision" dateTime={fecha}>{mostrarFecha(fecha)}</time>
    : '—';

const columnasIngresos = [
    { key: 'empresa', label: 'Empresa' },
    { key: 'facturas', label: 'N.º factura', format: facturas => facturas.join(', ') || '—' },
    { key: 'viajes', label: 'Viajes', numeric: true },
    { key: 'galones', label: 'Galones', numeric: true, format: valor => valor == null ? '—' : formatoGalones.format(valor) },
    { key: 'generado', label: 'Generado', numeric: true, format: ingresoVisual }
];

const columnasFacturasClientes = compact => [
    { key: 'empresa', label: 'Empresa' },
    { key: 'mes_servicio_desde', label: 'Mes del servicio', format: (mes, fila) => mostrarPeriodoMensual(mes, fila.mes_servicio_hasta) },
    { key: 'numero_factura', label: 'N.º factura' },
    { key: 'fecha_emision', label: 'Emisión', format: fechaFactura },
    { key: 'valor_factura', label: 'Valor factura', numeric: true, format: importeFactura('verde') },
    { key: 'retencion', label: 'Retención', numeric: true, format: importeFactura('morado') },
    { key: 'valor_neto', label: 'Neto a cobrar', numeric: true, format: importeFactura('verde') },
    { key: 'cobros', label: 'Comprobante', format: cobros => <Comprobantes items={cobros} compact={compact} /> },
    { key: 'cobrado_mes', label: 'Cobrado en el mes', numeric: true, format: importeFactura('verde') },
    { key: 'pendiente', label: 'Pendiente al cierre', numeric: true, format: (valor, fila) =>
        importeCierre(Number(valor) - Number(fila.saldo_incierto ?? 0), fila.saldo_incierto) },
    { key: 'fecha_ultimo_cobro', label: 'Último cobro del mes', format: fechaFactura }
];

const gruposFacturasClientes = [
    { label: 'Cliente', span: 2, tone: 'actividad' },
    { label: 'Factura', span: 5, tone: 'operacion' },
    { label: 'Cobros y saldos por cobrar', span: 4, tone: 'saldos' }
];

function Comprobantes({ items = [], compact }) {
    const referencias = [...new Set(items.map(({ comprobante }) => comprobante).filter(Boolean))].join(', ') || '—';
    if (compact || items.length <= 1) return referencias;
    const desglose = <ul className="resumen-comprobantes">
        {items.map(({ id_pago, fecha, comprobante, importe }) => <li key={id_pago}>
            {fechaFactura(fecha)} {importeFactura('verde')(importe)}
            {comprobante && <small className="resumen-factura-nota">Comprobante {comprobante}</small>}
        </li>)}
    </ul>;
    return <details className="resumen-cobros-detalle">
        <summary>{referencias === '—' ? `${items.length} cobros` : referencias}</summary>
        {desglose}
    </details>;
}

function cuotaProveedor(pago) {
    const { cantidad, estimados, previoSimilar } = progresoFactura({
        total: pago.valor_factura,
        saldo: pago.saldo_factura_tras_pago,
        historial: (pago.historial_importes ?? []).map(importe => ({ importe })),
        pagado_previo: pago.pagado_previo,
        importe_ajuste_cierre: pago.importe_ajuste_cierre
    });
    if (!cantidad) return '—';
    const cuota = cantidad + Number(previoSimilar);
    return `${cuota}D${estimados}`;
}

const columnasProveedores = [
    { key: 'proveedor', label: 'Proveedor' },
    { key: 'periodo_correspondiente', label: 'Mes correspondiente', format: mes => mes ? nombreMes(mes) : '—' },
    { key: 'numero_factura', label: 'N.º factura' },
    { key: 'fecha_emision', label: 'Emisión', format: fechaFactura },
    { key: 'total', label: 'Valor factura', numeric: true, format: importeFactura('morado') },
    { key: 'numero_cheque', label: 'N.º cheque' },
    { key: 'abonado_antes_mes', label: 'Abonado', numeric: true, format: importeFactura('azul') },
    { key: 'pagado', label: 'Pagado', numeric: true, format: importeFactura('verde') },
    { key: 'cuota', label: 'Cuota pagada', format: (_, fila) => cuotaProveedor(fila) },
    { key: 'ajustes_saldo', label: 'Ajustes al saldo', numeric: true, format: importeFactura('morado') },
    { key: 'saldo_tras_pago', label: 'Pendiente', numeric: true, format: importeFactura('rojo') },
    { key: 'fecha_pago', label: 'Fecha de pago', format: fechaFactura }
];

export function MensualContenido({ data, compact = false, encabezado, refresh }) {
    const ingresos = ingresosPorEmpresa(data.facturacion ?? []);
    const totalesFacturacion = totalesFacturacionMensual(data);
    const generado = totalesFacturacion.total_cobrable;
    const facturasClientes = [...(data.facturas_cobros_mes ?? [])]
        .sort((a, b) => ordenFactura.compare(a.numero_factura, b.numero_factura));
    const totalesClientes = totalesFacturasCobrosMes(facturasClientes);
    const proveedores = [...(data.pagos_proveedores_mes ?? [])].sort((a, b) =>
        Number(!a.numero_cheque) - Number(!b.numero_cheque)
        || ordenFactura.compare(a.numero_cheque ?? '', b.numero_cheque ?? '')
        || a.fecha_pago.localeCompare(b.fecha_pago)
        || ordenFactura.compare(a.numero_factura, b.numero_factura));
    const totalesProveedores = totalesPagosProveedores(proveedores);
    const hayAjustes = proveedores.some(fila => Number(fila.ajustes_saldo ?? 0) !== 0);
    const columnasPagos = columnasProveedores.filter(columna => hayAjustes || columna.key !== 'ajustes_saldo');
    const gruposProveedores = [
        { label: 'Proveedor', span: 2, tone: 'actividad' },
        { label: 'Factura', span: 3, tone: 'lavanda' },
        { label: 'Pagos del mes', span: columnasPagos.length - 5, tone: 'movimientos' }
    ];
    const consumo = data.consumo_mechita;
    const facturacionCostos = <>
            <section className="resumen-panel resumen-facturacion resumen-tabla-tono" data-tono="actividad">
                <h2>Ingresos de servicios de {nombreMes(data.mes)}</h2>
                <TablaInforme fillHeight columns={columnasIngresos} rows={ingresos}
                    totals={{ viajes: totalesFacturacion.viajes, galones: totalesFacturacion.galones, generado }} />
            </section>
            <section className="resumen-panel resumen-tabla-tono" data-tono="rosa">
                <h2>Costos y gastos del mes</h2>
                <TablaInforme fillHeight columns={[...columnasConceptos, { key: 'porcentaje', label: '% del total', numeric: true, format: value => `${value.toFixed(2)}%` }]}
                    rows={data.conceptos.map(row => ({
                        ...row,
                        porcentaje: Number(data.total_costos) ? Number(row.importe) * 100 / Number(data.total_costos) : 0
                    }))}
                    totals={{ importe: data.total_costos }} />
                {!compact && <RecibosMechita consumo={consumo} mes={data.mes} refresh={refresh} />}
                {consumo && (consumo.numero_factura || Number(consumo.registrado)>0) && <div className="resumen-consumo">
                    <strong>Mechita · Consumo mensual</strong>
                    {Number(consumo.provisional)!==0 && <>
                        <div>Consumo documentado {dinero(consumo.documentado)}</div>
                        <div>Ajuste provisional · Diferencia de Mechita con Capecomsil {dinero(consumo.provisional)}</div>
                    </>}
                    {consumo.numero_factura ? <>
                        <div>Factura {consumo.numero_factura} · {dinero(consumo.facturado)}
                            {Number(consumo.registrado) ? ' · Diferencia '+dinero(consumo.diferencia) : ' · Sin desglose operativo'}</div>
                        <div>Pagado {dinero(consumo.pagado)}
                            {Number(consumo.ajuste)!==0 && ' · Ajuste '+dinero(consumo.ajuste)} · Saldo actual {dinero(consumo.saldo)}</div>
                    </> : <div>Pendiente de facturar {dinero(consumo.pendiente_facturar)}</div>}
                </div>}
            </section>
    </>;
    const cobrosClientes = <section className="resumen-panel resumen-facturacion resumen-cobros-clientes">
        <h2>Facturas emitidas y cobros del mes</h2>
        <TablaInforme columns={columnasFacturasClientes(compact)}
            groups={gruposFacturasClientes} rows={facturasClientes}
            totals={totalesClientes} totalLabel="Totales del mes"
            empty="No hay facturas emitidas ni cobros registrados en este mes." />
    </section>;
    const pagosProveedores = <section className="resumen-panel resumen-pagos-proveedores">
        <h2>Pagos a proveedores</h2>
        <TablaInforme columns={columnasPagos} groups={gruposProveedores} rows={proveedores}
            totals={totalesProveedores} empty="No hay pagos a proveedores en este mes." />
    </section>;

    const prestamos = (Number(data.entradas_prestamos)>0 || Number(data.salidas_prestamos)>0) &&
        <section className="resumen-panel">
            <h2>Préstamos y devoluciones</h2>
            <p>Entradas {dinero(data.entradas_prestamos)} · Salidas {dinero(data.salidas_prestamos)}</p>
            <p>Incluidos en el flujo de caja. El resultado operativo se conserva.</p>
        </section>;
    if (compact) return <>
        <section className="resumen-parte-impresa">
            {encabezado}
            <div className="resumen-tablas-mes resumen-tablas-facturacion">{facturacionCostos}</div>
        </section>
        <section className="resumen-parte-impresa resumen-continuacion-impresa">
            <h2 className="resumen-mes-titulo">{nombreMes(data.mes)} · continuación</h2>
            <div className="resumen-tablas-mes resumen-tablas-facturacion">{cobrosClientes}{pagosProveedores}{prestamos}</div>
        </section>
    </>;
    return <div className="resumen-tablas-mes resumen-tablas-facturacion">{facturacionCostos}{cobrosClientes}{pagosProveedores}{prestamos}</div>;
}
