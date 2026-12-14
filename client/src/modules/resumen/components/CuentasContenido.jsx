import { TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { KpisResumen } from './KpisResumen.jsx';
import { ingresoVisual, pendienteVisual } from '../../../domain/importeVisual.js';
import { columnasClientes, columnasFacturas } from '../domain/resumen.js';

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
