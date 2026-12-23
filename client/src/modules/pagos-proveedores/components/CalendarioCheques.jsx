import { useState } from 'react';
import { Modal } from '../../../components/Modal/Modal.jsx';
import { dinero } from '../../../domain/dinero.js';
import { limitesMes } from '../../../domain/atajosResumen.js';
import { DetalleCheque } from './DetalleCheque.jsx';

const semana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function CalendarioCheques({ mes, cheques, chequeAbierto, alAjustar }) {
    const [seleccionado, seleccionar] = useState(chequeAbierto ?? null);
    const { fecha_desde, fecha_hasta } = limitesMes(mes);
    const inicio = (new Date(fecha_desde + 'T00:00:00Z').getUTCDay() + 6) % 7;
    const dias = Number(fecha_hasta.slice(-2));
    const semanas = Math.ceil((inicio + dias) / 7);
    const porFecha = Map.groupBy(cheques, cheque => cheque.fecha_pago);
    return <>
        <div className="registro-cheques-tabla-scroll">
            <table className="cheques-calendario" aria-label="Calendario mensual de cheques">
                <thead><tr>{semana.map(dia => <th scope="col" key={dia}>{dia}</th>)}</tr></thead>
                <tbody>{Array.from({ length: semanas }, (_, fila) => <tr key={fila}>
                    {semana.map((nombre, columna) => {
                        const dia = fila * 7 + columna - inicio + 1;
                        if (dia < 1 || dia > dias) return <td key={nombre} className="cheques-calendario-fuera" />;
                        const fecha = mes + '-' + String(dia).padStart(2, '0');
                        return <td key={nombre}><time dateTime={fecha}>{dia}</time>
                            {(porFecha.get(fecha) ?? []).map(cheque => <button type="button"
                                key={JSON.stringify([cheque.id_proveedor, cheque.id_prestamo, cheque.numero_cheque])}
                                aria-label={'Cheque ' + cheque.numero_cheque + ', ' + cheque.proveedor + ', ' + dinero(cheque.importe)}
                                onClick={() => seleccionar(cheque)}>
                                <span className="cheques-calendario-proveedor">{cheque.proveedor}</span>
                                <span className="cheques-calendario-numero">N.º {cheque.numero_cheque}</span>
                                <strong>{dinero(cheque.importe)}</strong>
                            </button>)}
                        </td>;
                    })}
                </tr>)}</tbody>
            </table>
        </div>
        <Modal className="cheque-modal" isOpen={Boolean(seleccionado)} title={seleccionado?.proveedor ?? ''}
            onClose={() => seleccionar(null)}>
            {seleccionado && <DetalleCheque cheque={seleccionado} alAjustar={(id, ajuste) => {
                seleccionar(cheque => ({ ...cheque, facturas: cheque.facturas.map(factura => factura.id_factura === id
                    ? { ...factura, ...ajuste, saldo: '0.00', dias_atraso: 0 } : factura) }));
                alAjustar(id, ajuste);
            }} />}
        </Modal>
    </>;
}
