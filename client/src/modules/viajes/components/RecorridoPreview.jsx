import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { Route, Coins } from 'lucide-react';
import { FormField } from '../../../components/FormField/FormField.jsx';
import { peajeVigente } from '../domain/peajes.js';
import { CaminoRecorrido } from './CaminoRecorrido.jsx';

export function RecorridoPreview({ recorrido, nombre, onSeleccionar, fecha, peajes = [], peajesLoaded = false, peajesError = '', puedeConsultarPeajes = false, onCrearTrayecto, onCrearPeaje, children }) {
    const tramos = recorrido.map(tramo => ({
        ...tramo,
        etiqueta: tramo.previo ? 'Tramo 1 · Hasta el terminal de carga' : 'Tramo ' + tramo.orden,
        nombreOrigen: nombre(tramo.origen),
        nombreDestino: nombre(tramo.destino),
        ruta: tramo.opciones.find(item => item.id_trayecto === tramo.id_trayecto)
    }));
    return <section className="viaje-recorrido" aria-label="Recorrido automático" aria-live="polite">
        <h3 className="viaje-recorrido-title"><Route size={20} aria-hidden="true" /> Recorrido automático</h3>
        <CaminoRecorrido tramos={tramos.map(tramo => ({ ...tramo, clave: tramo.orden, kilometros: tramo.ruta?.kilometros }))} />
        <ol className="recorrido-tramos-detalles" aria-label="Configuración de los tramos">{tramos.map(tramo => {
            const completo = tramo.origen && tramo.destino && ![tramo.origen, tramo.destino].includes('pendiente:');
            const faltaTrayecto = completo && tramo.origen !== tramo.destino && !tramo.opciones.length;
            const { ruta } = tramo;
            const peaje = peajeVigente(peajes, tramo.id_trayecto, fecha);
            const faltaPeaje = fecha && puedeConsultarPeajes && peajesLoaded && !peajesError && !peaje;
            const iconoPeaje = <Coins size={18} aria-hidden="true" />;
            return <li key={tramo.orden} className="recorrido-tramo">
                <h4 className="recorrido-tramo-titulo">{tramo.etiqueta}</h4>
                {tramo.opciones.length > 1 && <FormField name={`trayecto-${tramo.orden}`} label="Ruta a utilizar" type="select" options={tramo.opciones.map(item => ({ value: String(item.id_trayecto), label: `${item.nombre} (${item.kilometros} km)` }))} value={tramo.id_trayecto ? String(tramo.id_trayecto) : ''} onChange={event => onSeleccionar(tramo.clave, event.target.value)} />}
                {tramo.error ? <NotasDetalle className="recorrido-aviso-advertencia"
                    items={[completo ? tramo.error : 'Selecciona el origen y el destino para completar esta conexión.']} /> : ruta && <p className="recorrido-ruta">{ruta.nombre}</p>}
                {faltaTrayecto && (onCrearTrayecto
                    ? <div className="recorrido-accion">
                        <button type="button" className="btn-add" onClick={() => onCrearTrayecto(tramo)}>Crear trayecto</button>
                    </div>
                    : <NotasDetalle className="recorrido-aviso-advertencia" texto="Solicita la creación del trayecto a un usuario autorizado." />)}
                {ruta && <div className="recorrido-peaje">
                    {fecha && !faltaPeaje && iconoPeaje}
                    {!fecha ? <span className="recorrido-aviso-advertencia">{iconoPeaje}Selecciona la fecha del viaje para comprobar el peaje.</span>
                        : !puedeConsultarPeajes ? <span>El peaje se validará al guardar el viaje.</span>
                        : peajesError ? <span>No se pudo comprobar el peaje.</span>
                        : !peajesLoaded ? <span>Consultando peaje…</span>
                        : peaje ? <span>Peaje: {Number(peaje.importe).toLocaleString('es-EC', { style: 'currency', currency: 'USD' })}{Number(peaje.importe) === 0 ? ' · Sin costo' : ''}</span>
                        : <><span className="recorrido-aviso-advertencia">{iconoPeaje}No hay peaje configurado para la fecha del viaje.</span>{onCrearPeaje
                            ? <div className="recorrido-accion">
                                <button type="button" className="btn-add" onClick={() => onCrearPeaje(tramo)}>Configurar peaje</button>
                            </div>
                            : <span>Solicita la configuración a un usuario autorizado.</span>}</>}
                </div>}
            </li>;
        })}</ol>
        {children}
    </section>;
}
