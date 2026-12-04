import { importeVisual, ingresoVisual, salidaVisual, pendienteVisual } from '../../../domain/importeVisual.js';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { useRef } from 'react';
import { ArrowUpRight, Banknote, Receipt, Calculator, Wallet, Clock, Droplets, Truck, ClipboardList, FileText, Building2, CircleAlert } from 'lucide-react';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { puedeVerRuta } from '../../../app/routePermissions.js';
import { enlaceMes } from '../../../domain/atajosResumen.js';
import { TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { dinero, columnasConceptos, columnasClientes, columnasFacturas, movimientos, explicacionMovimientos, criterioMensual, nombreMes } from '../domain/resumen.js';

const iconos = {
    'Ingresos por viajes': Banknote, 'Costos y gastos': Receipt,
    'Resultado del mes': Calculator, 'Total cobrado': Wallet,
    'Pendiente por cobrar': Clock, 'Galones transportados': Droplets,
    'Viajes': Truck, 'Costos por resolver': ClipboardList,
    'Total por cobrar': Wallet, 'Saldo vencido': CircleAlert,
    'Facturas pendientes': FileText, 'Empresas con deuda': Building2
};

const colores = {
    'Ingresos por viajes': 'verde', 'Costos y gastos': 'naranja',
    'Resultado del mes': 'violeta', 'Total cobrado': 'verde',
    'Pendiente por cobrar': 'verde', 'Galones transportados': 'amarillo',
    'Viajes': 'azul', 'Costos por resolver': 'naranja',
    'Total por cobrar': 'verde', 'Saldo vencido': 'violeta',
    'Facturas pendientes': 'violeta', 'Empresas con deuda': 'azul'
};

export function Kpis({ items, estados = {}, configuracion = {} }) {
    return <div className="resumen-kpis">{items.map(([label, value, action]) => {
        const Icon = configuracion[label]?.icon ?? iconos[label] ?? FileText;
        const estado = estados[label];
        const color = configuracion[label]?.color ?? (estado?.color === 'rojo' || label === 'Resultado del mes' ? estado?.color ?? colores[label] : colores[label]);
        const Tag = action?.href ? 'a' : action?.onClick ? 'button' : 'div';
        return <Tag className={`resumen-kpi${action ? ' resumen-kpi-atajo' : ''}${color ? ` resumen-kpi--${color}` : ''}`} key={label}
            {...(action?.href ? { href: action.href } : action?.onClick ? { type: 'button', onClick: action.onClick } : {})}
            title={action?.title}>
            <span className="resumen-kpi-cabecera"><span className="resumen-kpi-icono"><Icon size={20} aria-hidden="true" /></span><span>{label}</span></span>
            <strong>{value}</strong>
            {estado && <span className="resumen-kpi-estado">{estado.texto}</span>}
            {action && <ArrowUpRight className="resumen-kpi-flecha" size={16} aria-hidden="true" />}
        </Tag>;
    })}</div>;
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
        <Kpis estados={{
            'Resultado del mes': Number(data.resultado) < 0 ? { color: 'rojo', texto: 'Pérdida' } : Number(data.resultado) > 0 ? { color: 'verde', texto: 'Resultado positivo' } : undefined,
            'Pendiente por cobrar': Number(data.cobros_pendientes) > 0 ? { color: 'amarillo', texto: 'Pendiente de cobro' } : undefined,
            'Costos por resolver': Number(data.costos_por_resolver) > 0 ? { color: 'amarillo', texto: 'Requiere atención' } : undefined
        }} items={[
            ['Ingresos por viajes', ingresoVisual(data.ingresos_viajes), link('/produccion', 'Consultar ingresos de los viajes del mes')], ['Costos y gastos', salidaVisual(data.total_costos), costs],
            ['Resultado del mes', importeVisual(data.resultado)], ['Total cobrado', ingresoVisual(data.cobros), link('/pagos', 'Ver cobros registrados en el mes')], ['Pendiente por cobrar', pendienteVisual(data.cobros_pendientes), link('/resumen', 'Ver saldo actual de las facturas emitidas en el mes', { vista: 'cuentas' })], ['Galones transportados', Number(data.galones ?? 0).toLocaleString('es-EC'), link('/produccion', 'Ver producción del mes')], ['Viajes', data.cantidad_viajes, link('/viajes', 'Ver viajes registrados con inicio en el mes')], ['Costos por resolver', data.costos_por_resolver ?? 0, link('/costos-viaje', 'Ver costos pendientes de resolver del mes', { situacion: 'PENDIENTE_RESOLVER' })]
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
            <section className="resumen-panel"><h2>Pagos por proveedor</h2><TablaInforme fillHeight columns={[
                { key: 'proveedor', label: 'Proveedor' }, { key: 'importe', label: 'Pagado', numeric: true, format: salidaVisual },
                { key: 'porcentaje', label: '% de pagos', numeric: true, format: value => `${value.toFixed(2)}%` }
            ]} rows={(data.proveedores ?? []).map(row => ({ ...row, porcentaje: Number(data.pagos_proveedores) ? Number(row.importe) * 100 / Number(data.pagos_proveedores) : 0 }))} totals={{ importe: data.pagos_proveedores }} /></section>
        </div>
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
    return <>
        <Kpis estados={{
            'Total por cobrar': Number(data.total_pendiente) > 0 ? { color: 'amarillo', texto: 'Pendiente de cobro' } : undefined,
            'Saldo vencido': Number(data.total_vencido) > 0 ? { color: 'rojo', texto: 'Vencido' } : undefined,
            'Facturas pendientes': Number(data.cantidad_facturas) > 0 ? { color: 'amarillo', texto: 'Pendientes' } : undefined,
            'Empresas con deuda': Number(data.cantidad_clientes) > 0 ? { color: 'amarillo', texto: 'Con saldo pendiente' } : undefined
        }} items={[
            ['Total por cobrar', pendienteVisual(data.total_pendiente)], ['Saldo vencido', pendienteVisual(data.total_vencido)],
            ['Facturas pendientes', data.cantidad_facturas], ['Empresas con deuda', data.cantidad_clientes]
        ]} />
        <section className="resumen-panel"><h2>Saldo por empresa</h2>
            <TablaInforme columns={columnasClientes} rows={data.clientes} totals={{ saldo: data.total_pendiente, vencido: data.total_vencido, cantidad_facturas: data.cantidad_facturas }} empty="No hay facturas pendientes de cobro." />
        </section>
        <NotasDetalle items={[<>Saldo actual de las facturas vigentes{desde && hasta ? (desde === hasta ? ' emitidas en ' + nombreMes(desde) : ' emitidas entre ' + nombreMes(desde) + ' y ' + nombreMes(hasta)) : ' de todos los períodos'}: neto cobrable menos cobros registrados y pagos previos reconocidos.</>, 'Los abonos no se reparten entre gasolineras.', 'Incluye abonos parciales; excluye anulaciones.', 'Una factura sin fecha de vencimiento no se marca como vencida.']} />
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
    ['resultado', 'Resultado'], ['cobros_pendientes', 'Pendiente por cobrar'], ['cobros', 'Total cobrado'], ['desembolsos', 'Desembolsos']]
        .map(([key, label]) => ({ key, label, numeric: true, format: ['total_costos', 'desembolsos'].includes(key) ? salidaVisual : key === 'cobros_pendientes' ? pendienteVisual : importeVisual }))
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
        {print && <NotasDetalle texto={criterioMensual} />}
    </div>;
}
