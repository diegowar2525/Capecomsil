import { ingresoVisual, salidaVisual } from '../../../domain/importeVisual.js';
import { useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { dinero } from '../../../domain/dinero.js';
import { columnasConceptos, filasOtrosPagos, resultadoOperaciones, sumarImportes, totalesFacturacionMensual } from '../domain/resumen.js';

import { importeCierre } from '../domain/importe-cierre.js';
import { mostrarFecha, mostrarPeriodoMensual, nombreMes } from '../../../domain/fechas.js';

const cobradoFacturacion = (valor, fila) => importeCierre(valor, fila.incierto, ingresoVisual);

const pendienteFacturacion = (valor, fila) => importeCierre(valor, fila.incierto);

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

const columnasFacturacion = [
    { key: 'empresa', label: 'Empresa' },
    { key: 'galones', label: 'Galones', numeric: true, format: valor => valor == null ? '—' : formatoGalones.format(valor) },
    { key: 'numero_factura', label: 'N. FACT', format: (numero, fila) => {
        if (!numero) return <span className="resumen-factura-nota" title="Sin factura vinculada">S/F</span>;
        const nota = fila.ajuste_transporte_desde
            ? 'Ajuste de transporte · ' + mostrarPeriodoMensual(fila.ajuste_transporte_desde, fila.mes_servicio)
            : null;
        return nota ? <>{numero}<span className="resumen-factura-nota">{nota}</span></> : numero;
    } },
    { key: 'fecha_emision', label: 'Emisión', format: fecha => fecha
        ? <time className="resumen-factura-emision" dateTime={fecha}>{mostrarFecha(fecha)}</time>
        : '—' },
    { key: 'subtotal_factura', label: 'Valor Factura', numeric: true, format: importeFactura('verde') },
    { key: 'retencion', label: 'Retención', numeric: true, format: importeFactura('morado') },
    { key: 'total_cobrable', label: 'Generado', numeric: true, format: value => importeCierre(value, 0, ingresoVisual) },
    { key: 'total_cobrado', label: 'Cobrado', numeric: true, format: cobradoFacturacion },
    { key: 'pendiente', label: 'Pendiente', numeric: true, format: pendienteFacturacion },
    { key: 'fecha_ultimo_cobro', label: 'Último cobro', format: fecha => fecha
        ? <time className="resumen-factura-emision" dateTime={fecha}>{mostrarFecha(fecha)}</time>
        : '—' }
];

const gruposFacturacion = [
    { label: 'Actividad', span: 2, tone: 'actividad' },
    { label: 'Factura', span: 4, tone: 'operacion' },
    { label: 'Cobros y saldos', span: 4, tone: 'saldos' }
];

const columnasProveedores = [
    { key: 'proveedor', label: 'Proveedor' },
    { key: 'total', label: 'Total a pagar', numeric: true, format: valor => importeCierreConColor('morado', valor, 0) },
    { key: 'pagado', label: 'Pagado', numeric: true, format: (valor, fila) => importeCierreConColor('verde', valor, fila.incierto) },
    { key: 'pendiente', label: 'Pendiente', numeric: true, format: (valor, fila) => importeCierreConColor('rojo', valor, fila.incierto) }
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
    const facturacion = [...(data.facturacion ?? [])].sort((a, b) => {
        if (!a.numero_factura || !b.numero_factura) return Number(!a.numero_factura) - Number(!b.numero_factura);
        return ordenFactura.compare(a.numero_factura, b.numero_factura);
    });
    const totalesFacturacion = totalesFacturacionMensual(data);
    const proveedores = data.proveedores_al_cierre ?? [];
    const camposProveedor = ['total', 'pagado', 'pendiente', 'incierto'];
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
                    irATabla(tablaFacturacion, 'Ver facturación y cobros por empresa')],
                ['Por cobrar', importeCierre(totalesFacturacion.pendiente, totalesFacturacion.incierto, dinero), 'rojo',
                    irATabla(tablaFacturacion, 'Ver pendiente de los servicios del mes')]
            ]} />
            <MiniTabla titulo="Proveedores" tono="violeta" filas={[
                ['Total a pagar a proveedores', importeCierreConColor('morado', data.proveedores_total_cierre, 0), 'violeta'],
                ['Pagado a proveedores', importeCierreConColor('verde', data.proveedores_pagado_cierre, data.proveedores_inciertos), 'verde'],
                ['Por pagar', importeCierreConColor('rojo', data.proveedores_pendiente_cierre, data.proveedores_inciertos), 'rojo']
            ]} />
        </div>;
    const facturacionCostos = <>
            <section ref={tablaFacturacion} tabIndex={-1} className="resumen-panel resumen-desglose-destino resumen-facturacion">
                <h2>Facturación y cobros por empresa</h2>
                <TablaInforme fillHeight columns={columnasFacturacion} groups={gruposFacturacion} rows={facturacion} totals={totalesFacturacion} />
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
            <section className="resumen-panel resumen-tabla-tono" data-tono="lavanda">
                <h2>Pagos a proveedores</h2>
                <TablaInforme fillHeight columns={columnasProveedores} rows={proveedores} totals={sumarImportes(proveedores, camposProveedor)} />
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
            <div className="resumen-tablas-mes resumen-tablas-facturacion">{facturacionCostos}</div>
        </section>
        <section className="resumen-parte-impresa resumen-continuacion-impresa">
            <h2 className="resumen-mes-titulo">{nombreMes(data.mes)} · continuación</h2>
            <div className="resumen-minitablas-continuacion">{miniTablas}</div>
            <div className="resumen-tablas-mes resumen-tablas-facturacion">{pagosMovimientos}</div>
        </section>
    </>;
    return <>
        {miniTablas}
        <div className="resumen-tablas-mes resumen-tablas-facturacion">{facturacionCostos}{pagosMovimientos}</div>
    </>;
}
