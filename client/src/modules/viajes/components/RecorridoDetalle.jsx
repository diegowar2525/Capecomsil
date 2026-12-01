import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { ArrowRight, Route } from 'lucide-react';
import { LugarRecorrido } from './RecorridoPreview.jsx';

export function RecorridoDetalle({ rows = [], title = 'Recorrido', tramoLabel, showTotal = true, children }) {
    const tramos = [...rows].sort((a, b) => Number(a.orden) - Number(b.orden));
    const punto = (tramo, lado) => tramo[`id_terminal_${lado}`] ? 'terminal:' : tramo[`id_gasolinera_${lado}`] ? 'gasolinera:' : '';
    const total = tramos.reduce((sum, tramo) => sum + Number(tramo.kilometros ?? 0), 0);
    return <section className="viaje-recorrido" aria-label={title}>
        <h3 className="viaje-recorrido-title"><Route size={20} aria-hidden="true" /> {title}</h3>
        {!tramos.length ? <NotasDetalle texto="No hay tramos registrados." /> : <>
            <ol>{tramos.map((tramo, index) => <li className="recorrido-tramo" key={tramo.id_tramo_viaje ?? index}>
                <div className="recorrido-conexion">
                    <LugarRecorrido punto={punto(tramo, 'origen')} nombre={() => tramo.nombre_origen ?? 'Origen sin registrar'} />
                    <div className="recorrido-enlace"><span>{tramoLabel ?? `Tramo ${tramo.orden ?? index + 1}`}</span><ArrowRight aria-label="hacia" /><small>{tramo.kilometros ?? '—'} km</small></div>
                    <LugarRecorrido punto={punto(tramo, 'destino')} nombre={() => tramo.nombre_destino ?? 'Destino sin registrar'} />
                </div>
                {children}
            </li>)}</ol>
            {showTotal && <p><strong>Kilómetros totales: {total.toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km</strong></p>}
        </>}
    </section>;
}
