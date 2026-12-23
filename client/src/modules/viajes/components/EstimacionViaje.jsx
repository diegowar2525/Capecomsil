import { useId } from 'react';
import { Fuel } from 'lucide-react';
import { FormNotice } from '../../../components/FormNotice/FormNotice.jsx';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { dinero } from '../../../domain/dinero.js';
import { mostrarFecha } from '../../../domain/fechas.js';

const numero = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });
const galones = valor => valor == null ? '—' : `${numero.format(valor)} gal`;
const costo = valor => valor == null ? '—' : dinero(Number(valor));
const porcentaje = (valor, capacidad) => capacidad > 0 ? `${Math.max(0, Math.min(100, valor / capacidad * 100))}%` : '0%';

function TanqueEstimado({ tanque, consumo, puedeConsultarSaldo }) {
    const saldo = tanque?.saldo == null ? null : Number(tanque.saldo);
    const capacidad = Number(tanque?.capacidad_galones) || Math.max(0, saldo);
    const restante = saldo != null && consumo != null ? Math.max(0, saldo - consumo) : null;
    const faltante = saldo != null && consumo != null ? Math.max(0, consumo - saldo) : 0;
    return <figure className="viaje-tanque">
        <figcaption>
            <span>Combustible consumido estimado</span>
            <strong>{consumo == null ? 'Pendiente de calcular' : galones(consumo)}</strong>
            {consumo != null && saldo != null && <span>De {galones(saldo)} disponibles antes del viaje</span>}
        </figcaption>
        <div className="viaje-tanque-cuerpo" style={{
            '--tanque-saldo': porcentaje(saldo, capacidad),
            '--tanque-restante': porcentaje(restante ?? saldo, capacidad)
        }}>
            <div className="viaje-tanque-niveles" aria-hidden="true" />
            <dl className="viaje-tanque-valores">
                <div><dt>Antes del viaje</dt><dd>{saldo == null ? 'Sin dato' : galones(saldo)}</dd></div>
                <div><dt>Restante estimado</dt><dd>{restante == null ? 'Sin dato' : galones(restante)}</dd></div>
            </dl>
        </div>
        {saldo == null && <p className="viaje-estimacion-nota">
            {!puedeConsultarSaldo ? 'Tu cuenta no tiene acceso al saldo del tanque.'
                : tanque?.fecha_inicio ? `El control del tanque inicia el ${mostrarFecha(tanque.fecha_inicio)}.`
                    : 'Este vehículo aún no tiene saldo inicial registrado.'}
            {tanque?.saldo_actual != null && <> Saldo actual: <strong>{galones(tanque.saldo_actual)}</strong>.</>}
        </p>}
        {faltante > 0 && <NotasDetalle className="recorrido-aviso-advertencia" role="status"
            texto={`Al saldo registrado le faltan ${galones(faltante)} para cubrir este recorrido.`} />}
    </figure>;
}

export function EstimacionViaje({ data, error, cargando, listo, reconsultar, puedeConsultarSaldo, choferSeleccionado }) {
    const id = useId();
    const recorrido = data?.recorrido;
    return <section className="viaje-estimacion" aria-labelledby={id}>
        <h3 id={id} className="viaje-recorrido-title"><Fuel size={20} aria-hidden="true" /> Estimación del viaje</h3>
        {!listo && <p className="viaje-estimacion-nota">Selecciona el vehículo y la fecha para consultar el combustible.</p>}
        {cargando && <p role="status" className="viaje-estimacion-nota">Calculando estimación…</p>}
        {error && <FormNotice variant="error">{error} <button type="button" className="btn btn-outline" onClick={reconsultar}>Reintentar</button></FormNotice>}
        {data && <>
            <TanqueEstimado tanque={data.tanque} consumo={recorrido?.galones_estimados} puedeConsultarSaldo={puedeConsultarSaldo} />
            {recorrido ? <>
                <table className="viaje-estimacion-costos">
                    <caption>Costos estimados del recorrido</caption>
                    <tbody>
                        <tr><th scope="row">Combustible{recorrido.kilometros != null && ` · ${numero.format(recorrido.kilometros)} km`}</th><td>{costo(recorrido.combustible)}</td></tr>
                        <tr><th scope="row">Peajes</th><td>{costo(recorrido.peajes)}</td></tr>
                        <tr><th scope="row">Viáticos</th><td>{costo(recorrido.viaticos)}</td></tr>
                    </tbody>
                    <tfoot><tr><th scope="row">Total estimado del recorrido</th><td>{costo(recorrido.total)}</td></tr></tfoot>
                </table>
                {recorrido.viaticos == null && !choferSeleccionado && <p className="viaje-estimacion-nota">Selecciona el chofer para estimar los viáticos.</p>}
                {recorrido.total == null && choferSeleccionado && <p className="viaje-estimacion-nota">El total estará disponible cuando se puedan calcular combustible, peajes y viáticos.</p>}
            </> : <p className="viaje-estimacion-nota">Completa el recorrido para estimar el consumo y los costos.</p>}
        </>}
    </section>;
}
