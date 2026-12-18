import { dinero } from '../../../domain/dinero.js';
import { mostrarPeriodoMensual } from '../../../domain/fechas.js';
import { enlaceMes } from '../../../domain/atajosResumen.js';

export function segmentosFactura(factura, cheque, retrospectivo = false) {
    const previo = { etiqueta: 'Importe agrupado anterior al corte', importe: factura.pagado_previo, tipo: 'previo' };
    const abonos = (factura.historial ?? []).map(pago => {
        const esChequeActual = cheque.id_pago == null
            ? pago.fecha === cheque.fecha_pago && pago.cheque === cheque.numero_cheque
                && (!pago.forma_pago || pago.forma_pago === 'CHEQUE')
            : pago.id_pago === cheque.id_pago;
        const mes = pago.fecha?.slice(0, 7);
        const destino = !retrospectivo && !esChequeActual && pago.cheque && mes >= '2025-01' && (!pago.forma_pago || pago.forma_pago === 'CHEQUE')
            ? enlaceMes('/facturas-proveedores', mes, { pestana: 'calendario', cheque: pago.cheque, fecha: pago.fecha, proveedor: cheque.id_proveedor })
            : undefined;
        return {
            etiqueta: esChequeActual ? 'Este cheque' : pago.cheque ? 'Cheque ' + pago.cheque : pago.forma_pago || 'Abono',
            fecha: pago.fecha,
            idPago: pago.id_pago,
            cheque: pago.cheque,
            importe: pago.importe,
            mes,
            comprobante: pago.comprobante,
            destino,
            tipo: esChequeActual ? 'actual' : 'abono'
        };
    });
    const posteriores = (factura.abonosPosteriores ?? []).map(pago => ({
        etiqueta: pago.cheque ? 'Abono posterior · Cheque ' + pago.cheque : 'Abono posterior',
        fecha: pago.fecha, idPago: pago.id_pago, importe: pago.importe, mes: pago.fecha?.slice(0, 7),
        comprobante: pago.comprobante, tipo: 'posterior'
    }));
    const pendiente = {
        etiqueta: 'Saldo pendiente',
        importe: factura.saldoFinal ?? factura.saldo,
        tipo: 'pendiente'
    };
    const ajuste = { etiqueta: 'Ajuste de cierre', importe: factura.importe_ajuste_cierre, tipo: 'ajuste' };
    return [previo, ...abonos, ...posteriores, ajuste, pendiente].filter(segmento => Number(segmento.importe) > 0);
}

export function BarraAbonos({ factura, segmentos, indice, seleccionar, abrirAbono }) {
    const activo = segmentos[indice];
    if (!activo) return null;
    const descripcionPago = ['actual', 'abono', 'posterior'].includes(activo.tipo) && [
        activo.tipo === 'actual' && activo.cheque ? 'Cheque ' + activo.cheque : activo.etiqueta,
        mostrarPeriodoMensual(activo.mes), activo.comprobante, dinero(activo.importe)
    ].filter(Boolean).join(' · ');

    return <div className="cheque-abonos">
        <div className="cheque-abonos-scroll">
            <div className="cheque-abonos-barra" role="group" aria-label={'Distribución de abonos de la factura ' + factura.numero_factura}>
                {segmentos.map((segmento, i) => {
                    const descripcion = [segmento.etiqueta, segmento.fecha?.replaceAll('-', '/'), dinero(segmento.importe)]
                        .filter(Boolean).join(' · ');
                    return <div key={i} className="cheque-abonos-tramo" style={{ flexGrow: Number(segmento.importe) }}>
                        {segmento.tipo === 'actual' && <span className="cheque-abonos-actual" aria-hidden="true">Actual</span>}
                        {segmento.destino ? <a href={segmento.destino} data-tipo={segmento.tipo} aria-label={descripcion}>
                            <span aria-hidden="true">{dinero(segmento.importe)}</span>
                        </a> : <button type="button" data-tipo={segmento.tipo} aria-label={descripcion}
                            aria-pressed={segmento === activo} onClick={() => {
                                seleccionar(i);
                                if (segmento.tipo !== 'actual' && segmento.idPago != null) abrirAbono?.(segmento.idPago);
                            }}>
                            <span aria-hidden="true">{dinero(segmento.importe)}</span>
                        </button>}
                    </div>;
                })}
            </div>
        </div>
        <div className="cheque-abonos-lectura">
            <span aria-live="polite">
                {activo.tipo === 'previo' && 'Importe previo agrupado · ' + dinero(activo.importe)}
                {activo.tipo === 'pendiente' && 'Pendiente · ' + dinero(activo.importe)}
                {activo.tipo === 'ajuste' && 'Ajuste de cierre · ' + dinero(activo.importe)}
                {descripcionPago}
            </span>
            <strong>Total factura · {dinero(factura.total)}</strong>
        </div>
    </div>;
}
