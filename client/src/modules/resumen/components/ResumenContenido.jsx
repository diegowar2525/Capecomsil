import { Kpis } from '../../../components/Kpis/Kpis.jsx';
import { importeVisual, ingresoVisual, salidaVisual, pendienteVisual } from '../../../domain/importeVisual.js';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { useRef } from 'react';
import { Banknote, Receipt, Calculator, Wallet, Clock, FileText, Building2, CircleAlert } from 'lucide-react';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { puedeVerRuta } from '../../../app/routePermissions.js';
import { enlaceMes } from '../../../domain/atajosResumen.js';
import { TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { dinero, columnasConceptos, columnasClientes, columnasFacturas, movimientos, explicacionMovimientos, criterioMensual, nombreMes } from '../domain/resumen.js';

const iconos = {
    'Ingresos por viajes': Banknote, 'Costos y gastos': Receipt,
    'Resultado del mes': Calculator, 'Total cobrado': Wallet,
    'Por cobrar al cierre': Clock, 'Total a pagar a proveedores': FileText,
    'Pagado a proveedores al cierre': Wallet, 'Por pagar al cierre': Clock,
    'Total por cobrar': Wallet, 'Saldo vencido': CircleAlert,
    'Facturas pendientes': FileText, 'Empresas con deuda': Building2
};

const colores = {
    'Ingresos por viajes': 'verde', 'Costos y gastos': 'naranja',
    'Resultado del mes': 'violeta', 'Total cobrado': 'verde',
    'Por cobrar al cierre': 'verde', 'Total a pagar a proveedores': 'azul',
    'Pagado a proveedores al cierre': 'violeta', 'Por pagar al cierre': 'naranja',
    'Total por cobrar': 'verde', 'Saldo vencido': 'violeta',
    'Facturas pendientes': 'violeta', 'Empresas con deuda': 'azul'
};

const criterioCierre = 'El cierre considera las facturas emitidas en cada mes y los abonos hasta su último día. Un rango indica pagos históricos cuya fecha exacta se desconoce.';

function importeCierre(valor, diferencia, formato = pendienteVisual) {
    if (valor == null) return '—';
    return Number(diferencia) > 0
        ? `${dinero(valor)} – ${dinero(Number(valor) + Number(diferencia))}`
        : formato(valor);
}

function KpisResumen({ items, estados }) {
    const configuracion = Object.fromEntries(items.map(([label]) => {
        const colorEstado = estados[label]?.color;
        const color = colorEstado === 'rojo' || label === 'Resultado del mes'
            ? colorEstado ?? colores[label] : colores[label];
        return [label, { icon: iconos[label], color }];
    }));
    return <Kpis items={items} estados={estados} configuracion={configuracion} />;
}

export function MensualContenido({ data, compact = false }) {
    const { permisos } = useAuth();
    const desglose = useRef(null);
    const link = (path, title, extra) => !compact && puedeVerRuta({ path }, permisos)
        ? { href: enlaceMes(path, data.mes, extra), title } : undefined;
    const costs = compact ? undefined : {
        title: 'Ver costos y gastos del mes', onClick: () => {
            desglose.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            desglose.current?.focus({ preventScroll: true });
        }
    };
    return <>
        <KpisResumen estados={{
            'Resultado del mes': Number(data.resultado) < 0 ? { color: 'rojo', texto: 'Pérdida' } : Number(data.resultado) > 0 ? { color: 'verde', texto: 'Resultado positivo' } : undefined,
            'Por cobrar al cierre': Number(data.cobros_pendientes) > 0 ? { color: 'amarillo', texto: 'Pendiente de cobro' } : undefined
        }} items={[
            ['Ingresos por viajes', ingresoVisual(data.ingresos_viajes), link('/produccion', 'Consultar ingresos de los viajes del mes')], ['Costos y gastos', salidaVisual(data.total_costos), costs],
            ['Resultado del mes', importeVisual(data.resultado)], ['Total cobrado', ingresoVisual(data.cobros), link('/pagos', 'Ver cobros registrados en el mes')],
            ['Por cobrar al cierre', importeCierre(data.cobros_pendientes, data.cobros_inciertos)],
            ['Total a pagar a proveedores', importeCierre(data.proveedores_total_cierre, 0, dinero)],
            ['Pagado a proveedores al cierre', importeCierre(data.proveedores_pagado_cierre, data.proveedores_inciertos, dinero)],
            ['Por pagar al cierre', importeCierre(data.proveedores_pendiente_cierre, data.proveedores_inciertos)]
        ]} />
        {data.costos_por_resolver > 0 && <NotasDetalle items={[<>{data.costos_por_resolver} costos por resolver · Estimado {dinero(data.estimado_por_resolver)}. No se descuentan hasta registrar su importe real.</>]} />}
        <div className="resumen-tablas-mes">
            <section className="resumen-panel"><h2>Producción por gasolinera</h2><TablaInforme fillHeight columns={[
                { key: 'gasolinera', label: 'Gasolinera' }, { key: 'viajes', label: 'Viajes', numeric: true },
                { key: 'entregas', label: 'Entregas', numeric: true }, { key: 'galones', label: 'Galones', numeric: true },
                { key: 'ingresos', label: 'Ingresos', numeric: true, format: ingresoVisual }
            ]} rows={data.produccion ?? []} totals={{
                galones: data.galones, ingresos: data.ingresos_viajes,
                entregas: (data.produccion ?? []).reduce((n, r) => n + r.entregas, 0)
            }} />
            </section>
            <section ref={desglose} tabIndex={-1} className="resumen-panel resumen-desglose-destino"><h2>Costos y gastos del mes</h2><TablaInforme fillHeight columns={[...columnasConceptos, { key: 'porcentaje', label: '% del costo', numeric: true, format: value => `${value.toFixed(2)}%` }]} rows={data.conceptos.map(row => ({ ...row, porcentaje: Number(data.total_costos) ? Number(row.importe) * 100 / Number(data.total_costos) : 0 }))} totals={{ importe: data.total_costos }} /></section>
            <section className="resumen-panel"><h2>Pagos a proveedores</h2><TablaInforme fillHeight columns={[
                { key: 'proveedor', label: 'Proveedor' }, { key: 'importe', label: 'Pagado', numeric: true, format: salidaVisual },
                { key: 'porcentaje', label: '% de pagos', numeric: true, format: value => `${value.toFixed(2)}%` }
            ]} rows={(data.proveedores ?? []).map(row => ({ ...row, porcentaje: Number(data.pagos_proveedores) ? Number(row.importe) * 100 / Number(data.pagos_proveedores) : 0 }))} totals={{ importe: data.pagos_proveedores }} /></section>
        </div>
        {data.sueldos_estimados != null && <section className="resumen-panel resumen-dinero-horizontal">
            <h2>Mechita · Sueldos del período</h2>
            <TablaInforme columns={[
                { key: 'sueldos_estimados', label: 'Sueldos estimados', numeric: true, format: dinero },
                { key: 'sueldos_por_pagar', label: 'Compromisos registrados', numeric: true, format: dinero },
                { key: 'sueldos_pagados', label: 'Pagado a Mechita a la fecha', numeric: true, format: dinero }
            ]} rows={[data]} />
        </section>}
        <section className="resumen-panel resumen-dinero-horizontal">
            <h2>Dinero cobrado y pagado en {nombreMes(data.mes)}</h2>
            <TablaInforme columns={movimientos(data).map((item, index) => ({ key: `movimiento_${index}`, label: item.concepto, numeric: true, format: index === 0 ? ingresoVisual : index === 4 ? importeVisual : salidaVisual }))}
                rows={[Object.fromEntries(movimientos(data).map((item, index) => [`movimiento_${index}`, item.importe]))]} />
            <NotasDetalle items={[<><strong>{explicacionMovimientos(data)}</strong></>]} />
        </section>
        {!compact && <NotasDetalle texto={criterioMensual} />}
        <NotasDetalle items={[`Remuneraciones automáticas hasta ${data.remuneraciones_hasta}. Los días posteriores aún no están completos.`]} />
        {(data.choferes_sin_fecha > 0 || data.dias_pendientes > 0) && <NotasDetalle role="alert" items={[<>El resultado puede estar incompleto: {data.choferes_sin_fecha} choferes sin fecha de inicio de trabajo y {data.dias_pendientes} días de remuneración pendientes de cálculo. Revisa la consulta de remuneraciones.</>]} />}
    </>;
}
export function CuentasContenido({ data, print = false, desde = '', hasta = '' }) {
    const saldosAFavor = data.saldos_a_favor ?? [];
    return <>
        <KpisResumen estados={{
            'Total por cobrar': Number(data.total_pendiente) > 0 ? { color: 'amarillo', texto: 'Pendiente de cobro' } : undefined,
            'Saldo vencido': Number(data.total_vencido) > 0 ? { color: 'rojo', texto: 'Vencido' } : undefined,
            'Facturas pendientes': Number(data.cantidad_facturas) > 0 ? { color: 'amarillo', texto: 'Pendientes' } : undefined,
            'Empresas con deuda': Number(data.cantidad_clientes) > 0 ? { color: 'amarillo', texto: 'Con saldo pendiente' } : undefined
        }} items={[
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
            <NotasDetalle items={['Estos cobros excedentes están pendientes de aplicar a facturas.']} />
        </section>}
        <NotasDetalle items={[<>Saldo actual de las facturas vigentes{desde && hasta ? (desde === hasta ? ' emitidas en ' + nombreMes(desde) : ' emitidas entre ' + nombreMes(desde) + ' y ' + nombreMes(hasta)) : ' de todos los períodos'}. El saldo descuenta los cobros registrados y pagos previos reconocidos.</>, 'La tabla incluye facturas pagadas y pendientes. Las tarjetas de deuda cuentan las que tienen saldo.', 'Los abonos no se reparten entre gasolineras.', 'Una factura sin fecha de vencimiento no se marca como vencida.']} />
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
        {factura.historico && <NotasDetalle items={[<>Documento histórico · {factura.archivo_origen} · {factura.hoja_origen}, fila {factura.fila_origen}. Sin liquidaciones del sistema.</>]} />}
        {Number(factura.importe_pagado_previo) > 0 && <p>Pagado antes del período migrado: <strong>{ingresoVisual(factura.importe_pagado_previo)}</strong></p>}
        <h4>Cobros de la factura</h4>
        <TablaInforme columns={[
            { key: 'fecha', label: 'Fecha' }, { key: 'comprobante', label: 'Comprobante' },
            { key: 'estado', label: 'Estado' }, { key: 'importe', label: 'Importe', numeric: true, format: ingresoVisual }
        ]} rows={factura.cobros ?? []} empty="Sin cobros registrados en el sistema." />
        {!factura.historico && <>
            <h4>Liquidaciones por gasolinera</h4>
            <TablaInforme columns={[
                { key: 'id_liquidacion', label: 'Liquidación' }, { key: 'gasolinera', label: 'Gasolinera' },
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
    { key: 'galones', label: 'Galones', numeric: true },
    ...[['ingresos_viajes', 'Ingresos'], ['total_costos', 'Costos y gastos'],
    ['resultado', 'Resultado'], ['cobros', 'Total cobrado'], ['desembolsos', 'Desembolsos']]
        .map(([key, label]) => ({ key, label, numeric: true, format: ['total_costos', 'desembolsos'].includes(key) ? salidaVisual : importeVisual })),
    { key: 'cobros_pendientes', label: 'Por cobrar al cierre', numeric: true, format: (value, row) => importeCierre(value, row.cobros_inciertos) },
    { key: 'proveedores_pendiente_cierre', label: 'Por pagar al cierre', numeric: true, format: (value, row) => importeCierre(value, row.proveedores_inciertos) }
];

export function PeriodoContenido({ data, print = false }) {
    return <div className={print ? 'resumen-periodo-print' : 'resumen-periodo'}>
        {data.meses.map(mes => print ? <section className="resumen-mes-impreso" key={mes.mes}>
            <h2 className="resumen-mes-titulo">{nombreMes(mes.mes)}</h2>
            <MensualContenido data={mes} compact />
        </section> : <details className="resumen-panel resumen-mes-detalle" key={mes.mes}>
            <summary>
                <strong>{nombreMes(mes.mes)}</strong>
                <span>Ingresos <b>{ingresoVisual(mes.ingresos_viajes)}</b></span>
                <span>Costos y gastos <b>{salidaVisual(mes.total_costos)}</b></span>
                <span>Resultado <b>{importeVisual(mes.resultado)}</b></span>
            </summary>
            <div className="resumen-mes-contenido"><MensualContenido data={mes} /></div>
        </details>)}
        <section className="resumen-panel resumen-periodo-totales">
            <h2>Totales del período</h2>
            <TablaInforme columns={columnasPeriodo} rows={data.meses} totals={data.totales} />
        </section>
        <NotasDetalle texto={criterioCierre} />
        {print && <NotasDetalle texto={criterioMensual} />}
    </div>;
}
