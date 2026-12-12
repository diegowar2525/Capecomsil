import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { Route } from 'lucide-react';
import { CaminoRecorrido } from './CaminoRecorrido.jsx';

function punto(tramo, lado) {
    if (tramo[`id_terminal_${lado}`]) return `terminal:${tramo[`id_terminal_${lado}`]}`;
    if (tramo[`id_gasolinera_${lado}`]) return `gasolinera:${tramo[`id_gasolinera_${lado}`]}`;
    return null;
}

export function RecorridoDetalle({ rows = [], title = 'Recorrido', tramoLabel, showTotal = true, children }) {
    const tramos = [...rows].sort((a, b) => Number(a.orden) - Number(b.orden)).map((tramo, index) => ({
        clave: tramo.id_tramo_viaje ?? index,
        origen: punto(tramo, 'origen'), destino: punto(tramo, 'destino'),
        nombreOrigen: tramo.nombre_origen ?? 'Origen sin registrar',
        nombreDestino: tramo.nombre_destino ?? 'Destino sin registrar',
        etiqueta: tramoLabel ?? `Tramo ${tramo.orden ?? index + 1}`,
        kilometros: tramo.kilometros
    }));
    const total = tramos.reduce((sum, tramo) => sum + Number(tramo.kilometros ?? 0), 0);
    return <section className="viaje-recorrido" aria-label={title}>
        <h3 className="viaje-recorrido-title"><Route size={20} aria-hidden="true" /> {title}</h3>
        {!tramos.length ? <NotasDetalle texto="No hay tramos registrados." /> : <>
            <CaminoRecorrido tramos={tramos} />
            {children}
            {showTotal && <p className="recorrido-total"><strong>Kilómetros totales: {total.toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km</strong></p>}
        </>}
    </section>;
}
