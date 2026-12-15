import { useState } from 'react';
import { dinero } from '../../../domain/dinero.js';
import { mostrarPeriodoMensual } from '../../../domain/fechas.js';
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

export function DetalleCheque({ cheque, retrospectivo = false, abrirAbono, alAjustar }) {
    return <div className="cheque-detalle">{cheque.facturas.map(factura =>
        <DetalleFactura key={factura.id_factura} factura={factura} cheque={cheque} retrospectivo={retrospectivo}
            abrirAbono={abrirAbono} alAjustar={alAjustar} />
    )}</div>;
}

function DetalleFactura({ factura, cheque, retrospectivo, abrirAbono, alAjustar }) {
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
    return <section className="cheque-factura">
        <header className="cheque-factura-cabecera">
            <div>
                <h3>Factura {factura.numero_factura}</h3>
                {factura.fecha_emision
                    ? <time dateTime={factura.fecha_emision}>{factura.fecha_emision.replaceAll('-', '/')}</time>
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
        <div className="cheque-factura-progreso">
            <span>{dinero(pagado)} pagados</span>
            <strong>{mostrarPorcentaje(porcentaje)}</strong>
        </div>
        <BarraAbonos factura={factura} segmentos={segmentos} indice={indice} seleccionar={seleccionar} abrirAbono={abrirAbono} />
        <CierreFacturaCheque factura={factura} alAjustar={alAjustar} />
    </section>;
}
