import { Fragment, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { dinero } from '../../../domain/dinero.js';
import { mostrarFecha } from '../../../domain/fechas.js';
import { DetalleCheque } from './DetalleCheque.jsx';

export function HojaCheques({ cheques, periodo, total }) {
    const [expandido, setExpandido] = useState(null);
    return <div className="registro-cheques-tabla-scroll">
        <table className="registro-cheques-tabla" aria-label={'Cheques de ' + periodo}>
            <thead><tr>
                <th scope="col"><span className="registro-cheques-oculto">Detalle</span></th>
                <th scope="col">Fecha</th><th scope="col">Cheque</th>
                <th scope="col">Proveedor</th><th scope="col">Facturas</th>
                <th scope="col" className="importe">Importe</th><th scope="col">Estado</th>
            </tr></thead>
            <tbody>{cheques.length ? cheques.map((cheque, indice) => {
                const abierto = expandido === indice;
                const detalleId = 'cheque-detalle-' + indice;
                return <Fragment key={JSON.stringify([cheque.fecha_pago, cheque.id_proveedor, cheque.id_prestamo, cheque.numero_cheque])}>
                    <tr className="registro-cheques-fila" data-expandido={abierto}>
                        <td><button type="button" className="registro-cheques-expandir" aria-expanded={abierto}
                            aria-controls={abierto ? detalleId : undefined} aria-label={'Detalle del cheque ' + cheque.numero_cheque + ' de ' + cheque.proveedor}
                            onClick={() => setExpandido(abierto ? null : indice)}>
                            <ChevronRight size={18} aria-hidden="true" />
                        </button></td>
                        <td>{mostrarFecha(cheque.fecha_pago)}</td><th scope="row">{cheque.numero_cheque}</th>
                        <td>{cheque.proveedor}</td><td>{cheque.id_prestamo ? 'Sin factura' : cheque.facturas.map(f => f.numero_factura).join(', ')}</td>
                        <td className="importe">{dinero(cheque.importe)}</td>
                        <td><span className="registro-cheques-estado">Registrado</span></td>
                    </tr>
                    {abierto && <tr id={detalleId}><td colSpan={7} className="registro-cheques-expandido">
                        <DetalleCheque cheque={cheque} />
                    </td></tr>}
                </Fragment>;
            }) : <tr><td colSpan={7}>Sin cheques registrados en este mes.</td></tr>}</tbody>
            <tfoot><tr><th scope="row" colSpan={5}>Total de {periodo}</th>
                <td className="importe">{dinero(total)}</td><td /></tr></tfoot>
        </table>
    </div>;
}
