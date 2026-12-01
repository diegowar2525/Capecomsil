import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { ArrowRight, Fuel, Warehouse, MapPin, Route, Coins } from 'lucide-react';
import { FormField } from '../../../components/FormField/FormField.jsx';
import { peajeVigente } from '../domain/peajes.js';

export function LugarRecorrido({ punto, nombre }) {
    const terminal = punto?.startsWith('terminal:');
    const gasolinera = punto?.startsWith('gasolinera:');
    const Icon = terminal ? Warehouse : gasolinera ? Fuel : MapPin;
    return <div className="recorrido-lugar">
        <span className="recorrido-lugar-icono"><Icon size={30} aria-hidden="true" /></span>
        <small>{terminal ? 'Terminal' : gasolinera ? 'Gasolinera' : 'Destino'}</small>
        <strong>{nombre(punto).replace(/^(Terminal|Gasolinera):\s*/, '')}</strong>
    </div>;
}

export function RecorridoPreview({ recorrido, nombre, onSeleccionar, fecha, peajes = [], peajesLoaded = false, peajesError = '', puedeConsultarPeajes = false, onCrearTrayecto, onCrearPeaje }) {
    return <section className="viaje-recorrido" aria-label="Recorrido automático" aria-live="polite">
        <h3 className="viaje-recorrido-title"><Route size={20} aria-hidden="true" /> Recorrido automático</h3>
        <ol>{recorrido.map(tramo => {
            const completo = tramo.origen && tramo.destino && ![tramo.origen, tramo.destino].includes('pendiente:');
            const ruta = tramo.opciones.find(item => item.id_trayecto === tramo.id_trayecto);
            const peaje = peajeVigente(peajes, tramo.id_trayecto, fecha);
            return <li key={tramo.orden} className="recorrido-tramo">
                <div className="recorrido-conexion">
                    <LugarRecorrido punto={tramo.origen} nombre={nombre} />
                    <div className="recorrido-enlace"><span>Tramo {tramo.orden}</span><ArrowRight aria-label="hacia" />{ruta && <small>{ruta.kilometros} km</small>}</div>
                    <LugarRecorrido punto={tramo.destino} nombre={nombre} />
                </div>
                {tramo.opciones.length > 1 && <FormField name={`trayecto-${tramo.orden}`} label="Ruta a utilizar" type="select" options={tramo.opciones.map(item => ({ value: String(item.id_trayecto), label: `${item.nombre} (${item.kilometros} km)` }))} value={tramo.id_trayecto ? String(tramo.id_trayecto) : ''} onChange={event => onSeleccionar(tramo.clave, event.target.value)} />}
                {tramo.error ? <NotasDetalle items={[<>{completo ? tramo.error : 'Selecciona el origen y el destino para completar esta conexión.'}</>]} /> : <p className="recorrido-ruta">{ruta?.nombre}</p>}
                {completo && tramo.origen !== tramo.destino && !tramo.opciones.length && (onCrearTrayecto
                    ? <button type="button" className="btn btn-outline" onClick={() => onCrearTrayecto(tramo)}>Crear trayecto</button>
                    : <NotasDetalle texto="Solicita la creación del trayecto a un usuario autorizado." />)}
                {ruta && <div className="recorrido-peaje"><Coins size={18} aria-hidden="true" />
                    {!fecha ? <span>Selecciona la fecha del viaje para comprobar el peaje.</span>
                        : !puedeConsultarPeajes ? <span>El peaje se validará al guardar el viaje.</span>
                        : peajesError ? <span>No se pudo comprobar el peaje.</span>
                        : !peajesLoaded ? <span>Consultando peaje…</span>
                        : peaje ? <span>Peaje: {Number(peaje.importe).toLocaleString('es-EC', { style: 'currency', currency: 'USD' })}{Number(peaje.importe) === 0 ? ' · Sin costo' : ''}</span>
                        : <><span>No hay peaje configurado para la fecha del viaje.</span>{onCrearPeaje
                            ? <button type="button" className="btn btn-outline" onClick={() => onCrearPeaje(tramo)}>Configurar peaje</button>
                            : <span>Solicita la configuración a un usuario autorizado.</span>}</>}
                </div>}
            </li>;
        })}</ol>
    </section>;
}
