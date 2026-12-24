import { useState } from 'react';
import { FormField } from '../../../components/FormField/FormField.jsx';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { requestJson } from '../../../services/http.js';
import { mostrarFecha } from '../../../domain/fechas.js';
import { dinero } from '../../../domain/dinero.js';
import './RecibosMechita.css';

const nombres = {
    VIATICO: 'Viático', PEAJE: 'Peaje', COMBUSTIBLE: 'Combustible', GASTO: 'Gasto adicional',
    MANTENIMIENTO: 'Mantenimiento', EXTRA: 'Sueldo extra', ANTICIPO: 'Anticipo',
    FLETE: 'Flete', PRESTAMO: 'Préstamo'
};

export function RecibosMechita({ consumo, mes, refresh }) {
    const { permisos = [] } = useAuth() ?? {};
    const [seleccion, elegir] = useState(null);
    const [error, avisar] = useState('');
    const [ocupado, guardar] = useState(false);
    const [filtro, filtrar] = useState('');
    const [monto, fijarMonto] = useState('');
    const lineas = consumo?.recibos ?? [];
    const pendientes = lineas.filter(r => !r.numero);
    const puede = refresh && permisos.includes('gastos.crear') && permisos.includes('compras.crear');
    const anticipo = seleccion === 'ANTICIPO';
    const cambiar = valor => { elegir(valor); avisar(''); fijarMonto(''); };
    async function registrar(event) {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(event.currentTarget));
        if (anticipo && !data.fecha.startsWith(mes + '-')) return avisar('El anticipo debe corresponder al mes seleccionado.');
        guardar(true);
        avisar('');
        try {
            await requestJson('/api/costos-operativos/recibos-mechita', { method:'POST', data: anticipo
                ? { ...data, monto, tipo:'ANTICIPO' }
                : { ...data, tipo:'RESPALDO', clave:seleccion.clave, monto:seleccion.monto } });
            cambiar(null);
            refresh();
        } catch (e) { avisar(e.message); }
        finally { guardar(false); }
    }
    return <details className="recibos-mechita">
        <summary>Recibos de Mechita · {lineas.length} movimientos
            {pendientes.length > 0 && <strong> · {pendientes.length} sin respaldo</strong>}
        </summary>
        {puede && !seleccion && <button type="button" className="btn btn-outline" onClick={() => cambiar('ANTICIPO')}>Registrar anticipo de sueldo</button>}
        {seleccion && <form key={seleccion.clave ?? 'nuevo'} onSubmit={registrar}>
            <fieldset disabled={ocupado}>
                <legend>{anticipo ? 'Nuevo anticipo financiado por Mechita'
                    : [nombres[seleccion.concepto], seleccion.descripcion, mostrarFecha(seleccion.fecha_operativa), dinero(seleccion.monto)].filter(Boolean).join(' · ')}</legend>
                {anticipo && <>
                    <label>Beneficiario<input name="beneficiario" required maxLength={150} /></label>
                    <FormField name="monto" label="Importe (USD)" type="money" min="0.01" step="0.01" required
                        value={monto} onChange={event => fijarMonto(event.target.value)} />
                </>}
                <label>Fecha del recibo<input name="fecha" type="date" required defaultValue={seleccion.fecha_operativa} /></label>
                <label>N.º de recibo<input name="numero" required maxLength={100} /></label>
                <button className="btn btn-primary">{anticipo ? 'Registrar anticipo' : 'Vincular recibo'}</button>
                <button className="btn btn-outline" type="button" onClick={() => cambiar(null)}>Cancelar</button>
            </fieldset>
            {error && <p role="alert">{error}</p>}
        </form>}
        {lineas.length > 0 && <>
            <label>Buscar por recibo, concepto o beneficiario
                <input type="search" value={filtro} onChange={e => filtrar(e.target.value)} />
            </label>
            <div className="recibos-listado"><table>
                <thead><tr><th>Gasto</th><th>Recibo</th><th>Concepto</th><th>Importe</th></tr></thead>
                <tbody>{[...pendientes, ...lineas.filter(r => r.numero)].filter(r =>
                    [r.numero,nombres[r.concepto],r.descripcion].join(' ').toLowerCase().includes(filtro.trim().toLowerCase())
                ).map(r => <tr key={r.clave}>
                    <td>{mostrarFecha(r.fecha_operativa)}</td>
                    <td>{r.numero ? <>{r.numero}{r.fecha !== r.fecha_operativa && <small> · {mostrarFecha(r.fecha)}</small>}</>
                        : puede && /^(EXTRA|GASTO|DIESEL|LEGADO|TALLER):/.test(r.clave)
                            ? <button type="button" disabled={ocupado} className="btn btn-outline" onClick={() => cambiar(r)}>Vincular</button>
                            : 'Sin respaldo'}</td>
                    <td>{nombres[r.concepto]}{r.descripcion && ' · ' + r.descripcion}</td>
                    <td>{dinero(r.monto)}{r.importe_modificado && ' · Revisar importe'}</td>
                </tr>)}</tbody>
            </table></div>
        </>}
    </details>;
}
