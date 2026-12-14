import { Kpis } from '../../../components/Kpis/Kpis.jsx';
import { importeVisual, ingresoVisual, salidaVisual, pendienteVisual } from '../../../domain/importeVisual.js';
import { useEffect, useRef } from 'react';
import { ArrowUpRight, Banknote, Receipt, Calculator, Wallet, FileText, Building2, CircleAlert } from 'lucide-react';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { puedeVerRuta } from '../../../app/routePermissions.js';
import { enlaceMes } from '../../../domain/atajosResumen.js';
import { TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { dinero, columnasConceptos, columnasClientes, columnasFacturas, movimientos, nombreMes } from '../domain/resumen.js';

const iconos = {
    'Ingresos por viajes': Banknote, 'Costos y gastos': Receipt,
    'Resultado del período': Calculator, 'Flujo neto': Wallet,
    'Total por cobrar': Wallet, 'Saldo vencido': CircleAlert,
    'Facturas pendientes': FileText, 'Empresas con deuda': Building2
};

const colores = {
    'Ingresos por viajes': 'verde', 'Costos y gastos': 'rojo',
    'Resultado del período': 'violeta', 'Flujo neto': 'violeta',
    'Total por cobrar': 'rojo', 'Saldo vencido': 'rojo',
    'Facturas pendientes': 'rojo', 'Empresas con deuda': 'azul'
};

function importeCierre(valor, diferencia, formato = pendienteVisual) {
    if (valor == null) return '—';
    return Number(diferencia) > 0
        ? `${dinero(valor)} – ${dinero(Number(valor) + Number(diferencia))}`
        : formato(valor);
}

const cobradoFacturacion = (valor, fila) => importeCierre(valor, fila.incierto, ingresoVisual);

const pendienteFacturacion = (valor, fila) => importeCierre(valor, fila.incierto);

const columnasFacturacion = [
    { key: 'gasolinera', label: 'Gasolinera' },
    { key: 'viajes', label: 'Viajes', numeric: true },
    { key: 'numero_factura', label: 'N. FACT', format: numero => numero || <span className="resumen-factura-nota" title="Sin factura vinculada">S/F</span> },
    { key: 'total_cobrable', label: 'Generado', numeric: true, format: value => importeCierre(value, 0, ingresoVisual) },
    { key: 'total_cobrado', label: 'Cobrado', numeric: true, format: cobradoFacturacion },
    { key: 'pendiente', label: 'Pendiente', numeric: true, format: pendienteFacturacion }
];

const columnasProveedores = [
    { key: 'proveedor', label: 'Proveedor', format: (nombre, fila) => fila.sinImportes
        ? <>{nombre}<br /><small>Sin importes registrados</small></> : nombre },
    { key: 'total', label: 'Total a pagar', numeric: true, format: valor => importeCierre(valor, 0, dinero) },
    { key: 'pagado', label: 'Pagado', numeric: true, format: (value, row) => importeCierre(value, row.incierto, dinero) },
    { key: 'pendiente', label: 'Pendiente', numeric: true, format: (value, row) => importeCierre(value, row.incierto) }
];

const columnasMovimientos = [
    { key: 'concepto', label: 'Concepto', format: (value, row) => row.detalle ? <small className="resumen-cobro-mes">{value}</small> : row.nota
        ? <>{value}<br /><small>{row.nota}</small></>
        : value },
    { key: 'importe', label: 'Importe', numeric: true, format: (value, row) => row.formato(value) }
];

function sumarImportes(rows, keys) {
    return Object.fromEntries(keys.map(key => [key,
        rows.reduce((suma, row) => suma + Math.round(Number(row[key] ?? 0) * 100), 0) / 100
    ]));
}

function KpisResumen({ items, estados = {} }) {
    const configuracion = Object.fromEntries(items.map(([label]) => {
        const color = estados[label]?.color ?? colores[label];
        return [label, { icon: iconos[label], color }];
    }));
    return <Kpis items={items} estados={estados} configuracion={configuracion} />;
}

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
    const { permisos } = useAuth();
    const desglose = useRef(null);
    const tablaFacturacion = useRef(null);
    const link = (path, title, extra) => !compact && puedeVerRuta({ path }, permisos)
        ? { href: enlaceMes(path, data.mes, extra), title } : undefined;
    const irATabla = (tabla, title) => compact ? undefined : {
        title, onClick: () => {
            tabla.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            tabla.current?.focus({ preventScroll: true });
        }
    };
    const facturacion = data.facturacion ?? [];
    const totalesFacturacion = { viajes: data.cantidad_viajes,
        ...sumarImportes(facturacion, ['total_cobrable', 'total_cobrado', 'pendiente', 'incierto']) };
    const proveedoresAlCierre = data.proveedores_al_cierre ?? [];
    const proveedores = proveedoresAlCierre.some(row => row.tipo_prestamo_mechita === 'SUELDOS')
        ? proveedoresAlCierre
        : [...proveedoresAlCierre, { proveedor: 'Mechita · Sueldos', sinImportes: true }];
    const camposProveedor = ['total', 'pagado', 'pendiente', 'incierto'];
    const resultado = Number(data.resultado);
    const miniTablas = <div className="resumen-minitablas">
            <MiniTabla titulo="Operaciones" tono="verde" filas={[
                ['Ingresos por viajes', dinero(data.ingresos_viajes), 'verde', link('/produccion', 'Consultar ingresos de los viajes del mes')],
                ['Costos y gastos', dinero(data.total_costos), 'rojo', irATabla(desglose, 'Ver costos y gastos del mes')],
                ['Resultado del mes', dinero(data.resultado), resultado < 0 ? 'rojo' : 'verde']
            ]} />
            <MiniTabla titulo="Cobros a clientes" tono="azul" filas={[
                ['Generado por los servicios del mes', dinero(totalesFacturacion.total_cobrable), 'verde'],
                ['Cobrado de los servicios del mes', importeCierre(totalesFacturacion.total_cobrado, totalesFacturacion.incierto, dinero), 'verde',
                    irATabla(tablaFacturacion, 'Ver facturación y cobros por gasolinera')],
                ['Por cobrar', importeCierre(totalesFacturacion.pendiente, totalesFacturacion.incierto, dinero), 'rojo',
                    irATabla(tablaFacturacion, 'Ver pendiente de los servicios del mes')]
            ]} />
            <MiniTabla titulo="Proveedores" tono="violeta" filas={[
                ['Total a pagar a proveedores', dinero(data.proveedores_total_cierre), 'azul'],
                ['Pagado a proveedores', importeCierre(data.proveedores_pagado_cierre, data.proveedores_inciertos, dinero), 'violeta'],
                ['Por pagar', importeCierre(data.proveedores_pendiente_cierre, data.proveedores_inciertos, dinero), 'rojo']
            ]} />
        </div>;
    const facturacionCostos = <>
            <section ref={tablaFacturacion} tabIndex={-1} className="resumen-panel resumen-desglose-destino">
                <h2>Facturación y cobros por gasolinera</h2>
                <TablaInforme fillHeight columns={columnasFacturacion} rows={facturacion} totals={totalesFacturacion} />
            </section>
            <section ref={desglose} tabIndex={-1} className="resumen-panel resumen-desglose-destino">
                <h2>Costos y gastos del mes</h2>
                <TablaInforme fillHeight columns={[...columnasConceptos, { key: 'porcentaje', label: '% del costo', numeric: true, format: value => `${value.toFixed(2)}%` }]}
                    rows={data.conceptos.map(row => ({ ...row, porcentaje: Number(data.total_costos) ? Number(row.importe) * 100 / Number(data.total_costos) : 0 }))}
                    totals={{ importe: data.total_costos }} />
            </section>
    </>;
    const pagosMovimientos = <>
            <section className="resumen-panel">
                <h2>Pagos a proveedores</h2>
                <TablaInforme fillHeight columns={columnasProveedores} rows={proveedores} totals={sumarImportes(proveedores, camposProveedor)} />
            </section>
            <section className="resumen-panel">
                <h2>Dinero cobrado y pagado en {nombreMes(data.mes)}</h2>
                <TablaInforme fillHeight columns={columnasMovimientos} rows={movimientos(data)}
                    totalLabel="Diferencia entre cobros y pagos" totals={{ importe: data.flujo_registrado, formato: importeVisual }} />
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
export function CuentasContenido({ data, print = false, periodo }) {
    const saldosAFavor = data.saldos_a_favor ?? [];
    return <>
        {periodo && <h2 className="resumen-mes-titulo">{periodo}</h2>}
        <KpisResumen items={[
            ['Total por cobrar', pendienteVisual(data.total_pendiente)], ['Saldo vencido', pendienteVisual(data.total_vencido)],
            ['Facturas pendientes', data.cantidad_facturas], ['Empresas con deuda', data.cantidad_clientes]
        ]} />
        <section className="resumen-panel"><h2>Saldo por empresa</h2>
            <TablaInforme columns={columnasClientes} rows={data.clientes} totals={{
                neto_facturas: data.total_neto, cobrado: data.total_abonado,
                saldo: data.total_pendiente, vencido: data.total_vencido,
                cantidad_facturas: data.cantidad_facturas_periodo ?? data.cantidad_facturas
            }} empty="No hay facturas vigentes en el período." />
        </section>
        {saldosAFavor.length > 0 && <section className="resumen-panel"><h2>Saldos a favor de clientes</h2>
            <TablaInforme columns={[
                { key: 'empresa', label: 'Empresa' },
                { key: 'importe', label: 'Saldo a favor', numeric: true, format: ingresoVisual }
            ]} rows={saldosAFavor} />
        </section>}
        {data.clientes.map(cliente => print ? <section key={cliente.id_empresa}>
            <h3>{cliente.empresa} · Pendiente: {pendienteVisual(cliente.saldo)}</h3><FacturasEmpresa facturas={cliente.facturas} print={print} />
        </section> : <details className="resumen-panel resumen-cliente" key={cliente.id_empresa}>
            <summary>{cliente.empresa}<span>{cliente.cantidad_facturas} facturas · {pendienteVisual(cliente.saldo)}</span></summary>
            <FacturasEmpresa facturas={cliente.facturas} print={print} />
        </details>)}
    </>;
}

function DetalleFacturaCuenta({ factura }) {
    return <>
        {factura.historico && factura.archivo_origen && <p><small>
            Documento histórico · {factura.archivo_origen} · {factura.hoja_origen}, fila {factura.fila_origen}
        </small></p>}
        {Number(factura.importe_pagado_previo) > 0 && <p>Pagado antes del período migrado: <strong>{ingresoVisual(factura.importe_pagado_previo)}</strong></p>}
        <h4>Cobros de la factura</h4>
        <TablaInforme columns={[
            { key: 'fecha', label: 'Fecha' }, { key: 'comprobante', label: 'Comprobante' },
            { key: 'estado', label: 'Estado' }, { key: 'importe', label: 'Importe', numeric: true, format: ingresoVisual }
        ]} rows={factura.cobros ?? []} empty="Sin cobros registrados en el sistema." />
        {(!factura.historico || factura.liquidaciones?.length > 0) && <>
            <h4>{factura.historico ? 'Liquidaciones conciliadas por gasolinera' : 'Liquidaciones por gasolinera'}</h4>
            <TablaInforme columns={[
                { key: 'id_liquidacion', label: 'Liquidación' }, { key: 'gasolinera', label: 'Gasolinera' },
                ...(factura.historico ? [{ key: 'cliente_documento', label: 'Cliente del documento' }] : []),
                { key: 'desde', label: 'Desde' }, { key: 'hasta', label: 'Hasta' },
                { key: 'total', label: 'Neto liquidado', numeric: true, format: ingresoVisual }
            ]} rows={factura.liquidaciones ?? []} />
        </>}
    </>;
}
function FacturasEmpresa({ facturas, print }) {
    return <>
        <TablaInforme columns={columnasFacturas} rows={facturas} totals={{
            valor_neto: facturas.reduce((s, f) => s + Number(f.valor_neto), 0),
            cobrado: facturas.reduce((s, f) => s + Number(f.cobrado), 0),
            saldo: facturas.reduce((s, f) => s + Number(f.saldo), 0)
        }} />
        {facturas.map(factura => print ? <section key={factura.id_factura}>
            <h4>Factura {factura.numero_factura}</h4><DetalleFacturaCuenta factura={factura} />
        </section> : <details className="resumen-panel" key={factura.id_factura}>
            <summary>Factura {factura.numero_factura} · Cobros y liquidaciones</summary>
            <DetalleFacturaCuenta factura={factura} />
        </details>)}
    </>;
}

const columnasPeriodo = [
    { key: 'mes', label: 'Mes', format: nombreMes },
    { key: 'cantidad_viajes', label: 'Viajes', numeric: true },
    ...[['ingresos_viajes', 'Ingresos'], ['total_costos', 'Costos y gastos'],
    ['resultado', 'Resultado'], ['cobros', 'Total cobrado'], ['desembolsos', 'Desembolsos'], ['flujo_registrado', 'Flujo neto']]
        .map(([key, label]) => ({ key, label, numeric: true, format: ['total_costos', 'desembolsos'].includes(key) ? salidaVisual : importeVisual })),
    { key: 'cobros_pendientes', label: 'Por cobrar', numeric: true, format: (value, row) => importeCierre(value, row.cobros_inciertos) },
    { key: 'proveedores_pendiente_cierre', label: 'Por pagar', numeric: true, format: (value, row) => importeCierre(value, row.proveedores_inciertos) }
];

const gruposConsolidado = [
    { label: 'Actividad', span: 2 },
    { label: 'Operación', span: 3 },
    { label: 'Movimientos de dinero', span: 3 },
    { label: 'Saldos', span: 2 }
];

export function ConsolidadoContenido({ data, onVerMes }) {
    const { meses, totales } = data;
    const columnas = columnasPeriodo.map(column => column.key === 'mes' && onVerMes
        ? { ...column, format: mes => <button type="button" className="resumen-enlace-mes"
            onClick={() => onVerMes(mes)}>{nombreMes(mes)}</button> }
        : column);
    const signo = valor => Number(valor) < 0 ? 'rojo' : Number(valor) > 0 ? 'verde' : undefined;
    return <div className="resumen-consolidado">
        <KpisResumen estados={{
            'Resultado del período': { color: signo(totales.resultado) },
            'Flujo neto': { color: signo(totales.flujo_registrado) }
        }} items={[
            ['Ingresos por viajes', ingresoVisual(totales.ingresos_viajes)],
            ['Costos y gastos', salidaVisual(totales.total_costos)],
            ['Resultado del período', importeVisual(totales.resultado)],
            ['Flujo neto', importeVisual(totales.flujo_registrado)]
        ]} />
        <section className="resumen-panel">
            <h2>Totales del período</h2>
            <TablaInforme columns={columnas} groups={gruposConsolidado} rows={meses}
                totals={{ ...totales, cobros_pendientes: null, proveedores_pendiente_cierre: null }} />
        </section>
    </div>;
}

export function PeriodoContenido({ data, print = false, mesDetalle }) {
    const informe = useRef(null);
    useEffect(() => {
        if (mesDetalle && !print) informe.current.querySelector('details[open] > summary')?.focus();
    }, [mesDetalle, print]);
    useEffect(() => {
        if (!print) return;
        const articulo = informe.current.closest('.informe-impresion');
        const paginas = [...informe.current.querySelectorAll('.resumen-mes-contenido-impreso')];
        const limpiar = () => paginas.forEach(pagina => {
            pagina.parentElement.classList.remove('resumen-mes-dividido', 'resumen-minitablas-en-continuacion');
            pagina.style.removeProperty('zoom');
            [...pagina.children].forEach(parte => {
                parte.classList.remove('resumen-parte-densa');
                parte.style.removeProperty('zoom');
            });
        });
        const ajustar = () => {
            // La geometría paginada puede incluir saltos en las medidas del navegador.
            if (window.matchMedia('print').matches) return;
            limpiar();
            articulo.classList.add('informe-impresion-midiendo');
            // A4 horizontal con 19 mm de márgenes y 11 mm de reserva.
            const alto = 180 * 96 / 25.4;
            const encabezado = informe.current.offsetTop;
            const escalaReducida = 0.95;
            const cabe = (bloque, limite) => bloque.getBoundingClientRect().height <= limite;
            paginas.forEach((pagina, i) => {
                const disponible = alto - (i === 0 ? encabezado : 0);
                if (cabe(pagina, disponible)) return;
                pagina.style.zoom = String(escalaReducida);
                if (cabe(pagina, disponible)) return;

                pagina.style.removeProperty('zoom');
                pagina.parentElement.classList.add('resumen-mes-dividido');
                const partes = [...pagina.children];
                const limites = [disponible, alto];
                if (!partes.every((parte, indice) => cabe(parte, limites[indice]))) {
                    partes.forEach(parte => { parte.style.zoom = String(escalaReducida); });
                    partes.forEach((parte, indice) => {
                        if (!cabe(parte, limites[indice])) parte.classList.add('resumen-parte-densa');
                    });
                    if (!cabe(partes[0], disponible)) {
                        pagina.parentElement.classList.add('resumen-minitablas-en-continuacion');
                    }
                }
            });
            articulo.classList.remove('informe-impresion-midiendo');
        };
        ajustar();
        const imagen = articulo.querySelector('.informe-membrete img');
        imagen?.addEventListener('load', ajustar);
        window.addEventListener('beforeprint', ajustar);
        return () => {
            limpiar();
            imagen?.removeEventListener('load', ajustar);
            window.removeEventListener('beforeprint', ajustar);
        };
    }, [data, print]);
    return <div ref={informe} className={print ? 'resumen-periodo-print' : 'resumen-periodo'}>
        {data.meses.map(mes => print ? <section className="resumen-mes-impreso" key={mes.mes}>
            <div className="resumen-mes-contenido-impreso">
                <MensualContenido data={mes} compact />
            </div>
        </section> : <details className="resumen-panel resumen-mes-detalle" key={mes.mes}
            open={mes.mes === mesDetalle || undefined}>
            <summary>
                <strong>{nombreMes(mes.mes)}</strong>
                <span>Ingresos <b>{ingresoVisual(mes.ingresos_viajes)}</b></span>
                <span>Costos y gastos <b>{salidaVisual(mes.total_costos)}</b></span>
                <span>Resultado <b>{importeVisual(mes.resultado)}</b></span>
            </summary>
            <div className="resumen-mes-contenido"><MensualContenido data={mes} /></div>
        </details>)}
    </div>;
}
