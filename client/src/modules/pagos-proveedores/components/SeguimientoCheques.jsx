import { IndicadorCarga } from '../../../components/IndicadorCarga/IndicadorCarga.jsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Modal } from '../../../components/Modal/Modal.jsx';
import { dinero } from '../../../domain/dinero.js';
import { mostrarPeriodoMensual } from '../../../domain/fechas.js';
import { requestJson } from '../../../services/http.js';
import { progresoFactura } from '../domain/progreso-factura.js';
import { filasSeguimiento } from '../domain/seguimiento-pagos.js';
import { DetalleCheque, mostrarPorcentaje } from './DetalleCheque.jsx';

export function SeguimientoCheques({ mes, meses, inicio, api, cambiarMes }) {
    const [datos, setDatos] = useState(null);
    const [seleccionado, seleccionar] = useState(null);
    const [mesDelAbono, fijarMesDelAbono] = useState(null);
    const panel = useRef(null);
    const posicionado = useRef(false);
    const desde = meses[0];
    const hasta = meses.at(-1);
    const clave = desde + '/' + hasta;
    const columnaDestino = mesDelAbono === mes ? meses.indexOf(mes) : inicio;
    useEffect(() => {
        const abort = new AbortController();
        requestJson(api + '?' + new URLSearchParams({ desde, hasta }), { signal: abort.signal })
            .then(cheques => { if (!abort.signal.aborted) setDatos({ clave, filas: filasSeguimiento(cheques) }); })
            .catch(error => { if (!abort.signal.aborted) setDatos({ clave, error: error.message }); });
        return () => abort.abort();
    }, [api, clave, desde, hasta]);
    useLayoutEffect(() => {
        const scroll = panel.current;
        if (!scroll) return;
        const [identidad, ...columnas] = scroll.querySelectorAll('thead th');
        const columna = columnas[columnaDestino];
        if (!columna) return;
        const left = scroll.scrollLeft + columna.getBoundingClientRect().left -
            scroll.getBoundingClientRect().left - identidad.offsetWidth;
        const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        scroll.scrollTo({ left, behavior: posicionado.current && !reducir ? 'smooth' : 'instant' });
        posicionado.current = true;
    }, [datos, columnaDestino]);

    if (datos?.clave !== clave) return <IndicadorCarga etiqueta="Cargando seguimiento…" compacto />;
    if (datos.error) return <p role="alert">{datos.error}</p>;
    function abrirAbono(idPago) {
        const facturaId = seleccionado.pago.detalle.facturas[0].id_factura;
        const fila = datos.filas.find(({ factura }) => factura.id_factura === facturaId);
        const pago = fila && Array.from(fila.pagos.values()).flat().find(abono => abono.id_pago === idPago);
        if (!pago) return;
        const destino = pago.fecha.slice(0, 7);
        seleccionar({ clave, pago });
        fijarMesDelAbono(destino);
        cambiarMes(destino);
    }
    function aplicarAjuste(id, ajuste) {
        const actualizarPago = pago => ({
            ...pago, detalle: { ...pago.detalle, facturas: pago.detalle.facturas.map(factura =>
                ({ ...factura, ...ajuste, saldoFinal: '0.00' })) }
        });
        setDatos(datos => ({ ...datos, filas: datos.filas.map(fila => fila.factura.id_factura === id ? {
            ...fila, factura: { ...fila.factura, ...ajuste, saldo: '0.00' },
            pagos: new Map(Array.from(fila.pagos, ([mes, pagos]) => [mes, pagos.map(actualizarPago)]))
        } : fila) }));
        seleccionar(activo => ({ ...activo, pago: actualizarPago(activo.pago) }));
    }
    return <>
        <div ref={panel} className="registro-cheques-tabla-scroll cheques-seguimiento-scroll"
            role="region" aria-label="Hoja de seguimiento desplazable" tabIndex={0}>
            <table className="cheques-seguimiento" style={{ '--cantidad-meses': meses.length }} aria-label="Seguimiento de pagos por factura">
                <thead><tr>
                    <th scope="col">Proveedor y factura</th>
                    {meses.map(periodo => <th key={periodo} scope="col" data-mes-activo={periodo === mes}>
                        {mostrarPeriodoMensual(periodo)}
                    </th>)}
                </tr></thead>
                <tbody>{datos.filas.length ? datos.filas.map(({ factura, proveedor, pagos }) =>
                    <tr key={factura.id_factura}>
                        <th scope="row"><strong>{proveedor}</strong><span>Factura {factura.numero_factura}</span>
                            {Number(factura.importe_ajuste_cierre) > 0 && <span className="cheques-seguimiento-estado"
                                data-estado="liquidada">Liquidada por ajuste</span>}
                        </th>
                        {meses.map(periodo => <td key={periodo}>
                            {(pagos.get(periodo) ?? []).map(pago => {
                                const corte = pago.detalle.facturas[0];
                                const liquidada = Number(corte.saldo) === 0;
                                return <button type="button" key={pago.id_pago} className="cheques-seguimiento-pago"
                                    onClick={() => seleccionar({ clave, pago })}>
                                    <span><time dateTime={pago.fecha}>{pago.fecha.replaceAll('-', '/')}</time> · Cheque {pago.cheque}</span>
                                    <strong>{dinero(pago.importe)}</strong>
                                    <span className="cheques-seguimiento-estado"
                                        data-estado={liquidada ? 'liquidada' : 'pendiente'}>
                                        {mostrarPorcentaje(progresoFactura(corte).porcentaje)} pagado · {liquidada
                                            ? 'Liquidada' : dinero(corte.saldo) + ' pendientes'}
                                    </span>
                                </button>;
                            })}
                        </td>)}
                    </tr>) : <tr><td colSpan={meses.length + 1}>Sin cheques registrados.</td></tr>}</tbody>
            </table>
        </div>
        <Modal className="cheque-modal" conservarDesplazamiento isOpen={seleccionado?.clave === clave}
            title={seleccionado ? 'Cheque ' + seleccionado.pago.cheque : ''} onClose={() => seleccionar(null)}>
            {seleccionado && <>
                <p>Estado al abono del {seleccionado.pago.fecha.replaceAll('-', '/')}</p>
                <DetalleCheque key={seleccionado.pago.id_pago} cheque={seleccionado.pago.detalle} retrospectivo
                    alAjustar={aplicarAjuste} abrirAbono={abrirAbono} />
            </>}
        </Modal>
    </>;
}
