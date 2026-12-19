import { ingresoVisual, salidaVisual } from '../../../domain/importeVisual.js';
import { useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { dinero } from '../../../domain/dinero.js';
import { columnasConceptos, filasFacturacionMensual, filasOtrosPagos, resultadoOperaciones, sumarImportes, totalesFacturacionMensual } from '../domain/resumen.js';

import { importeCierre } from '../domain/importe-cierre.js';
import { mostrarFecha, mostrarPeriodoMensual, nombreMes } from '../../../domain/fechas.js';
import { progresoFactura } from '../../pagos-proveedores/domain/progreso-factura.js';

const formatoGalones = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });
const ordenFactura = new Intl.Collator('es-EC', { numeric: true });
const importeConColor = (tono, valor, contenido) => valor == null ? '—' : (
    <span className={`importe-visual importe-visual--${Number(valor) === 0 ? 'neutro' : tono}`}>
        {contenido}
    </span>
);
const importeFactura = tono => valor => importeConColor(tono, valor, dinero(valor));
const importeCierreConColor = (tono, valor, diferencia) => importeConColor(
    tono, valor, importeCierre(valor, diferencia, dinero)
);
const fechaFactura = fecha => fecha
    ? <time className="resumen-factura-emision" dateTime={fecha}>{mostrarFecha(fecha)}</time>
    : '—';
const listaCobros = (fila, mostrar) => fila.cobros_mes?.length
    ? <div className="resumen-lista-cobros">{fila.cobros_mes.map((cobro, indice) =>
        <div key={indice}>{mostrar(cobro)}</div>
    )}</div>
    : '—';
const ultimaCuota = fila => {
    const { cantidad, estimados, previoSimilar } = progresoFactura({
        total: fila.valor_neto, saldo: fila.saldo_cierre, historial: fila.cuotas_cobradas, pagado_previo: fila.pagado_previo
    });
    if (!cantidad) return '—';
    const numero = cantidad + Number(previoSimilar);
    return <span title={estimados > numero ? 'Total de cuotas estimado según el importe de los abonos' : undefined}>
        {numero}D{estimados}{estimados > numero && <small className="resumen-factura-nota">Estimado</small>}
    </span>;
};

const columnasFacturacion = [
    { key: 'empresa', label: 'Empresa' },
    { key: 'mes_servicio_desde', label: 'Mes de liquidación o servicio',
        format: (desde, fila) => mostrarPeriodoMensual(desde, fila.mes_servicio_hasta) || '—' },
    { key: 'galones', label: 'Galones', numeric: true, format: valor => valor == null ? '—' : formatoGalones.format(valor) },
    { key: 'numero_factura', label: 'N.º factura', format: (numero, fila) => <>
        {numero}
        {fila.emitida_despues_del_cierre && <span className="resumen-factura-nota">Emitida después del cierre</span>}
    </> },
    { key: 'fecha_emision', label: 'Emisión', format: fechaFactura },
    { key: 'valor_factura', label: 'Valor factura', numeric: true, format: importeFactura('verde') },
    { key: 'retencion', label: 'Retención', numeric: true, format: importeFactura('morado') },
    { key: 'facturado_mes', label: 'Neto emitido', numeric: true, format: ingresoVisual },
    { key: 'cobros_mes', label: 'Fecha de cobro', format: (_, fila) => listaCobros(fila, cobro => fechaFactura(cobro.fecha)) },
    { key: 'cheques', label: 'N.º cheque', format: (_, fila) => listaCobros(fila, cobro => cobro.cheque ?? '—') },
    { key: 'ultima_cuota', label: 'Última cuota pagada', format: (_, fila) => ultimaCuota(fila) },
    { key: 'cobrado_mes', label: 'Cobrado en el mes', numeric: true, format: ingresoVisual },
    { key: 'variacion_no_cobrada', label: 'Otros movimientos', numeric: true, format: importeFactura('morado') },
    { key: 'saldo_cierre', label: 'Saldo al cierre', numeric: true, format: importeFactura('rojo') }
];

const gruposFacturacion = [
    { label: 'Actividad', span: 3, tone: 'actividad' },
    { label: 'Factura', span: 4, tone: 'operacion' },
    { label: 'Cobros y saldos del mes', span: 7, tone: 'saldos' }
];

const columnasProveedores = [
    { key: 'proveedor', label: 'Proveedor' },
    { key: 'numero_factura', label: 'N.º factura' },
    { key: 'concepto', label: 'Concepto' },
    { key: 'fecha_emision', label: 'Emisión', format: fechaFactura },
    { key: 'fecha_vencimiento', label: 'Vencimiento', format: fechaFactura },
    { key: 'total', label: 'Valor considerado', numeric: true, format: importeFactura('morado') },
    { key: 'numero_cheque', label: 'N.º cheque' },
    { key: 'fecha_pago', label: 'Fecha de pago', format: fechaFactura },
    { key: 'pagado', label: 'Pagado', numeric: true, format: importeFactura('verde') },
    { key: 'saldo_tras_pago', label: 'Saldo tras el pago', numeric: true, format: importeFactura('rojo') }
];

const gruposProveedores = [
    { label: 'Identificación', span: 2, tone: 'actividad' },
    { label: 'Factura', span: 3, tone: 'lavanda' },
    { label: 'Pagos del mes', span: 5, tone: 'movimientos' }
];

function filaOtrosPagos(concepto, importe) {
    return <span className="resumen-otro-pago">
        <span>{concepto}</span><span className="importe">{importe == null ? '—' : salidaVisual(importe)}</span>
    </span>;
}

const columnasOtrosPagos = [
    { key: 'concepto', label: 'Pagos', format: (concepto, fila) => filaOtrosPagos(concepto, fila.importe) }
];

function TextoResumen({ accion, children }) {
    if (!accion) return children;
    const Tag = accion.href ? 'a' : 'button';
    const props = accion.href ? { href: accion.href } : { type: 'button', onClick: accion.onClick };
    return <Tag className="resumen-minitabla-accion" title={accion.title} {...props}>
        {children}<ArrowUpRight size={13} aria-hidden="true" />
    </Tag>;
}

function MiniTabla({ titulo, tono, filas }) {
    return <section className={`resumen-panel resumen-minitabla resumen-kpi--${tono}`}>
        <table>
            <caption>{titulo}</caption>
            <tbody>{filas.map(([etiqueta, importe, tono, accion], indice) =>
                <tr className={`resumen-kpi--${tono}`} key={etiqueta}>
                    <td className="resumen-signo">{['+', '−', '='][indice]}</td>
                    <th scope="row"><TextoResumen accion={accion}>{etiqueta}</TextoResumen></th>
                    <td className="resumen-minitabla-importe">{importe}</td>
                </tr>)}</tbody>
        </table>
    </section>;
}

export function MensualContenido({ data, compact = false }) {
    const desglose = useRef(null);
    const tablaFacturacion = useRef(null);
    const irATabla = (tabla, title) => compact ? undefined : {
        title, onClick: () => {
            tabla.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            tabla.current?.focus({ preventScroll: true });
        }
    };
    const facturacion = filasFacturacionMensual(data);
    const totalesSeguimiento = sumarImportes(facturacion,
        ['facturado_mes', 'cobrado_mes', 'variacion_no_cobrada', 'saldo_cierre']);
    const totalesFacturacion = totalesFacturacionMensual(data);
    const proveedores = [...(data.pagos_proveedores_mes ?? [])].sort((a, b) =>
        Number(!a.numero_cheque) - Number(!b.numero_cheque)
        || ordenFactura.compare(a.numero_cheque ?? '', b.numero_cheque ?? '')
        || a.fecha_pago.localeCompare(b.fecha_pago)
        || ordenFactura.compare(a.numero_factura, b.numero_factura));
    const ingresos = totalesFacturacion.total_cobrable;
    const resultado = resultadoOperaciones(ingresos, data.total_costos);
    const miniTablas = <div className="resumen-minitablas">
            <MiniTabla titulo="Operaciones" tono="verde" filas={[
                ['Ingresos', dinero(ingresos), 'verde', irATabla(tablaFacturacion, 'Ver facturación y cobros por empresa')],
                ['Costos y gastos', dinero(data.total_costos), 'rojo', irATabla(desglose, 'Ver costos y gastos del mes')],
                ['Resultado del mes', dinero(resultado), resultado < 0 ? 'rojo' : 'verde']
            ]} />
            <MiniTabla titulo="Cobros a clientes" tono="azul" filas={[
                ['Generado por los servicios del mes', importeCierreConColor('verde', totalesFacturacion.total_cobrable, 0), 'verde'],
                ['Cobrado hasta el vencimiento', importeCierreConColor('verde', totalesFacturacion.total_cobrado, totalesFacturacion.incierto), 'verde',
                    irATabla(tablaFacturacion, 'Ver seguimiento mensual de cobros')],
                ['Por cobrar', importeCierre(totalesFacturacion.pendiente, totalesFacturacion.incierto, dinero), 'rojo',
                    irATabla(tablaFacturacion, 'Ver seguimiento mensual de saldos')]
            ]} />
            <MiniTabla titulo="Proveedores" tono="violeta" filas={[
                ['Total a pagar a proveedores', importeCierreConColor('morado', data.proveedores_total_cierre, 0), 'violeta'],
                ['Pagado hasta fin del mes siguiente', importeCierreConColor('verde', data.proveedores_pagado_cierre, data.proveedores_inciertos), 'verde'],
                ['Por pagar', importeCierreConColor('rojo', data.proveedores_pendiente_cierre, data.proveedores_inciertos), 'rojo']
            ]} />
        </div>;
    const facturacionCostos = <>
            <section ref={tablaFacturacion} tabIndex={-1} className="resumen-panel resumen-desglose-destino resumen-facturacion resumen-facturacion-seguimiento">
                <h2>Facturación y cobros por empresa</h2>
                <TablaInforme columns={columnasFacturacion} groups={gruposFacturacion} rows={facturacion}
                    totals={totalesSeguimiento} empty="No hay facturas de servicios ni cobros en este mes." />
            </section>
            <section ref={desglose} tabIndex={-1} className="resumen-panel resumen-desglose-destino resumen-tabla-tono" data-tono="rosa">
                <h2>Costos y gastos del mes</h2>
                <TablaInforme fillHeight columns={[...columnasConceptos, { key: 'porcentaje', label: '% del total', numeric: true, format: value => `${value.toFixed(2)}%` }]}
                    rows={data.conceptos.map(row => ({
                        ...row,
                        porcentaje: Number(data.total_costos) ? Number(row.importe) * 100 / Number(data.total_costos) : 0
                    }))}
                    totals={{ importe: data.total_costos }} />
            </section>
    </>;
    const otrosPagos = filasOtrosPagos(data);
    const totalOtrosPagos = sumarImportes(otrosPagos, ['importe']);
    const pagosMovimientos = <>
            <section className="resumen-panel resumen-pagos-proveedores">
                <h2>Pagos a proveedores</h2>
                <TablaInforme columns={columnasProveedores} groups={gruposProveedores} rows={proveedores}
                    totals={sumarImportes(proveedores, ['pagado'])} empty="No hay pagos a proveedores en este mes." />
            </section>
            <section className="resumen-panel resumen-movimientos resumen-tabla-tono" data-tono="turquesa">
                <h2>Otros pagos de {mostrarPeriodoMensual(data.mes).toLocaleLowerCase('es-EC')}</h2>
                <TablaInforme fillHeight columns={columnasOtrosPagos} rows={otrosPagos}
                    totals={totalOtrosPagos} totalLabel={filaOtrosPagos('Total de salidas', totalOtrosPagos.importe)} />
            </section>
    </>;

    if (compact) return <>
        <section className="resumen-parte-impresa">
            <h2 className="resumen-mes-titulo">{nombreMes(data.mes)}</h2>
            {miniTablas}
            <div className="resumen-tablas-mes resumen-tablas-facturacion resumen-tablas-seguimiento">{facturacionCostos}</div>
        </section>
        <section className="resumen-parte-impresa resumen-continuacion-impresa">
            <h2 className="resumen-mes-titulo">{nombreMes(data.mes)} · continuación</h2>
            <div className="resumen-minitablas-continuacion">{miniTablas}</div>
            <div className="resumen-tablas-mes resumen-tablas-facturacion">{pagosMovimientos}</div>
        </section>
    </>;
    return <>
        {miniTablas}
        <div className="resumen-tablas-mes resumen-tablas-facturacion resumen-tablas-seguimiento">{facturacionCostos}{pagosMovimientos}</div>
    </>;
}
