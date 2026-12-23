import { useState } from 'react';
import { dinero } from '../../../domain/dinero.js';
import { mostrarFecha, mostrarPeriodoMensual } from '../../../domain/fechas.js';
import { progresoFactura } from '../domain/progreso-factura.js';
import { Badge } from '../../../components/Badge/Badge.jsx';
import { BarraAbonos, segmentosFactura } from './BarraAbonos.jsx';
import { CierreFacturaCheque } from './CierreFacturaCheque.jsx';

const formatoPorcentaje = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });

export function mostrarPorcentaje(porcentaje) {
    return porcentaje < 100 && porcentaje >= 99.95
        ? 'Más del 99,9 %'
        : formatoPorcentaje.format(porcentaje) + ' %';
}

export function DetalleCheque({ cheque, retrospectivo = false, alAjustar, abrirAbono }) {
    if (cheque.id_prestamo) return <a href={`#/prestamos?detalle=${cheque.id_prestamo}`}>Consultar en Préstamos</a>;
    return <div className="cheque-detalle">{cheque.facturas.map(factura =>
        <DetalleFactura key={factura.id_factura} factura={factura} cheque={cheque} retrospectivo={retrospectivo}
            alAjustar={alAjustar} abrirAbono={abrirAbono} />
    )}</div>;
}

function DetalleFactura({ factura, cheque, retrospectivo, alAjustar, abrirAbono }) {
    const segmentos = segmentosFactura(factura, cheque, retrospectivo);
    const [seleccionado, seleccionar] = useState(null);
    const indice = seleccionado ?? Math.max(0, segmentos.findIndex(segmento => segmento.tipo === 'actual'));
    const tramo = segmentos[indice];
    const esPendiente = tramo?.tipo === 'pendiente';
    const esPosterior = tramo?.tipo === 'posterior';
    const previoSinContar = segmentos[0]?.tipo === 'previo' ? 1 : 0;
    const { pagado, porcentaje, cantidad, estimados, previoSimilar } = progresoFactura(factura);
    const previoAgrupado = Number(factura.pagado_previo) > 0 && !previoSimilar;
    const tituloCuota = previoSimilar ? 'El importe previo cuenta como una cuota por su similitud con los abonos registrados'
        : estimados > cantidad ? 'Total de abonos estimado al ritmo de los abonos registrados' : 'Abonos registrados';
    const cuota = indice + 1 - (previoSimilar ? 0 : previoSinContar);
    const esPrevioAgrupado = previoAgrupado && tramo?.tipo === 'previo';
    const textoPrevio = cantidad + (cantidad === 1 ? ' abono registrado' : ' abonos registrados') + ' + importe previo';
    const textoCuota = tramo?.tipo === 'ajuste' ? 'Ajuste' : esPendiente ? 'Pendiente' : esPosterior ? 'Abono posterior'
        : esPrevioAgrupado ? textoPrevio : `Cuota ${cuota}D${estimados}`;
    const pagosCheque = (factura.historial ?? []).filter(pago => cheque.id_pago != null
        ? pago.id_pago === cheque.id_pago
        : pago.cheque === cheque.numero_cheque && pago.fecha === cheque.fecha_pago
            && (!pago.forma_pago || pago.forma_pago === 'CHEQUE'));
    const comprobantes = [...new Set(pagosCheque.map(pago => pago.comprobante?.trim()).filter(Boolean))];
    const observaciones = [...new Set(pagosCheque.map(pago => pago.observacion?.trim()).filter(Boolean))];
    return <section className="cheque-factura">
        <header className="cheque-factura-cabecera">
            <div>
                <h3>Factura {factura.numero_factura}</h3>
                {factura.fecha_emision
                    ? <time dateTime={factura.fecha_emision}>Emitida el {mostrarFecha(factura.fecha_emision)}</time>
                    : <span>{mostrarPeriodoMensual(factura.mes_origen)}</span>}
            </div>
            <div className="cheque-factura-indicadores">
                {factura.dias_atraso > 0 && <Badge variant="warning">
                    {factura.dias_atraso} {factura.dias_atraso === 1 ? 'día' : 'días'} de atraso
                </Badge>}
                {Number(factura.saldo) > 0 && !factura.fecha_vencimiento &&
                    <small>Sin fecha de vencimiento</small>}
                {(esPendiente || esPosterior || esPrevioAgrupado || cantidad > 0) && <h3 className="cheque-factura-cuotas"
                    title={esPrevioAgrupado ? 'El importe anterior al corte reúne abonos sin fechas ni cantidad confirmada'
                        : esPendiente || esPosterior ? undefined : tituloCuota}>
                    <span aria-hidden="true" className="cheque-cuotas-reserva">Pendiente</span>
                    {factura.abonosPosteriores?.length > 0 &&
                        <span aria-hidden="true" className="cheque-cuotas-reserva">Abono posterior</span>}
                    <span aria-hidden="true" className="cheque-cuotas-reserva">Cuota {cantidad + Number(previoSimilar)}D{estimados}</span>
                    {previoAgrupado && <span aria-hidden="true" className="cheque-cuotas-reserva">{textoPrevio}</span>}
                    <span>{textoCuota}</span>
                </h3>}
            </div>
        </header>
        <div className="cheque-factura-datos">
            <strong>Conceptos de la factura</strong>
            {factura.conceptos?.length ? <ul>{factura.conceptos.map(({ descripcion, total }, i) =>
                <li key={i}><span>{descripcion}</span><strong>{dinero(total)}</strong></li>
            )}</ul> : <p>Sin conceptos registrados.</p>}
            {(factura.fecha_vencimiento || comprobantes.length > 0 || observaciones.length > 0) && <dl>
                {factura.fecha_vencimiento && <div><dt>Vencimiento</dt><dd>{mostrarFecha(factura.fecha_vencimiento)}</dd></div>}
                {comprobantes.length > 0 && <div><dt>Comprobante</dt><dd>{comprobantes.join(' · ')}</dd></div>}
                {observaciones.length > 0 && <div><dt>Observaciones del pago</dt><dd>{observaciones.join(' · ')}</dd></div>}
            </dl>}
        </div>
        <div className="cheque-factura-progreso">
            <span>{dinero(pagado)} pagados</span>
            <strong>{mostrarPorcentaje(porcentaje)}</strong>
        </div>
        <BarraAbonos factura={factura} segmentos={segmentos} indice={indice} seleccionar={seleccionar} abrirAbono={abrirAbono} />
        <CierreFacturaCheque factura={factura} alAjustar={alAjustar} />
    </section>;
}
