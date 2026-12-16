import { ingresoVisual, salidaVisual } from '../../../domain/importeVisual.js';
import { useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { puedeVerRuta } from '../../../app/routePermissions.js';
import { enlaceMes } from '../../../domain/atajosResumen.js';
import { TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { dinero } from '../../../domain/dinero.js';
import { columnasConceptos, filasOtrosPagos } from '../domain/resumen.js';

import { importeCierre } from '../domain/importe-cierre.js';
import { mostrarFecha, mostrarPeriodoMensual, nombreMes } from '../../../domain/fechas.js';

const cobradoFacturacion = (valor, fila) => importeCierre(valor, fila.incierto, ingresoVisual);

const pendienteFacturacion = (valor, fila) => importeCierre(valor, fila.incierto);

const formatoGalones = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });

const columnasFacturacion = [
    { key: 'gasolinera', label: 'Gasolinera' },
    { key: 'viajes', label: 'Viajes', numeric: true },
    { key: 'galones', label: 'Galones', numeric: true, format: valor => valor == null ? '—' : formatoGalones.format(valor) },
    { key: 'numero_factura', label: 'N. FACT', format: numero =>
        numero || <span className="resumen-factura-nota" title="Sin factura vinculada">S/F</span> },
    { key: 'fecha_emision', label: 'Emisión', format: fecha => fecha
        ? <time className="resumen-factura-emision" dateTime={fecha}>{mostrarFecha(fecha)}</time>
        : '—' },
    { key: 'total_cobrable', label: 'Generado', numeric: true, format: value => importeCierre(value, 0, ingresoVisual) },
    { key: 'total_cobrado', label: 'Cobrado', numeric: true, format: cobradoFacturacion },
    { key: 'pendiente', label: 'Pendiente', numeric: true, format: pendienteFacturacion },
    { key: 'fecha_ultimo_cobro', label: 'Último cobro', format: fecha => fecha
        ? <time className="resumen-factura-emision" dateTime={fecha}>{mostrarFecha(fecha)}</time>
        : '—' }
];

const columnasProveedores = [
    { key: 'proveedor', label: 'Proveedor' },
    { key: 'total', label: 'Total a pagar', numeric: true, format: valor => importeCierre(valor, 0, dinero) },
    { key: 'pagado', label: 'Pagado', numeric: true, format: (value, row) => importeCierre(value, row.incierto, dinero) },
    { key: 'pendiente', label: 'Pendiente', numeric: true, format: (value, row) => importeCierre(value, row.incierto) }
];

function filaOtrosPagos(concepto, importe) {
    return <span className="resumen-otro-pago">
        <span>{concepto}</span><span className="importe">{importe == null ? '—' : salidaVisual(importe)}</span>
    </span>;
}

const columnasOtrosPagos = [
    { key: 'concepto', label: 'Pagos', format: (concepto, fila) => filaOtrosPagos(concepto, fila.importe) }
];

function sumarImportes(rows, keys) {
    return Object.fromEntries(keys.map(key => [key,
        rows.reduce((suma, row) => suma + Math.round(Number(row[key] ?? 0) * 100), 0) / 100
    ]));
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
        ...sumarImportes(facturacion, ['galones']),
        ...sumarImportes(facturacion.filter(fila => fila.principal !== false),
            ['total_cobrable', 'total_cobrado', 'pendiente', 'incierto']) };
    const proveedores = data.proveedores_al_cierre ?? [];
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
                ['Cobrado hasta el vencimiento', importeCierre(totalesFacturacion.total_cobrado, totalesFacturacion.incierto, dinero), 'verde',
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
    const otrosPagos = filasOtrosPagos(data);
    const totalOtrosPagos = sumarImportes(otrosPagos, ['importe']);
    const pagosMovimientos = <>
            <section className="resumen-panel">
                <h2>Pagos a proveedores</h2>
                <TablaInforme fillHeight columns={columnasProveedores} rows={proveedores} totals={sumarImportes(proveedores, camposProveedor)} />
            </section>
            <section className="resumen-panel resumen-movimientos">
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
