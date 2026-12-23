import { lugarConTipo } from '../domain/recorrido.js';
import { useId } from 'react';
import { ClipboardList } from 'lucide-react';
import { FormField } from '../../../components/FormField/FormField.jsx';

export function ViajeCabecera({ cabecera, salida, origen, lugares, opcionesVehiculos, opcionesChoferes, onCabecera, onOrigen }) {
    const titleId = useId();
    return (
        <section className="viaje-card" aria-labelledby={titleId}>
            <header className="viaje-card-header"><ClipboardList size={19} aria-hidden="true" /><h3 id={titleId}>Datos del viaje</h3></header>
            <div className="form-grid viaje-card-body">
                <FormField name="fecha_inicio" label="Fecha del viaje" type="date" required value={cabecera.fecha_inicio} onChange={(event) => onCabecera("fecha_inicio", event.target.value)} />
                <FormField name="id_vehiculo" label="Vehículo" type="select" options={opcionesVehiculos} required value={cabecera.id_vehiculo} onChange={(event) => onCabecera('id_vehiculo', event.target.value)} />
                <FormField name="id_chofer" label="Chofer" type="select" options={opcionesChoferes} required value={cabecera.id_chofer} onChange={(event) => onCabecera('id_chofer', event.target.value)} />
                {salida && (
                    <FormField name="partida" label="Punto de partida del vehículo" type="select"
                        options={lugares.map(lugarConTipo)}
                        value={salida.cargando ? '' : salida.partida}
                        disabled={salida.cargando} required
                        onChange={event => salida.setPartida(event.target.value)} />
                )}
                {salida.desdeTerminal && (
                    <label style={{ gridColumn: '1 / -1' }}>
                        <input type="checkbox" checked={salida.elegirCarga}
                            onChange={event => onOrigen(event.target.checked ? '' : null)} /> Cargar en otro terminal
                    </label>
                )}
                {salida.partida && (!salida.desdeTerminal || salida.elegirCarga) && (
                    <FormField name="origen" label="Terminal de carga" type="select" options={lugares.filter(item => item.value.startsWith('terminal:') && item.value !== salida.partida)} required value={origen} onChange={(event) => onOrigen(event.target.value)} />
                )}
                {salida?.aviso && <div role="status" style={{ gridColumn: '1 / -1' }}>
                    {salida.partida && origen && salida.partida !== origen && (
                        <strong>Antes de cargar: {lugares.find(l => l.value === salida.partida)?.label} → {lugares.find(l => l.value === origen)?.label}</strong>
                    )}
                    <div><small>{salida.aviso}</small></div>
                </div>}
            </div>
        </section>
    );
}
