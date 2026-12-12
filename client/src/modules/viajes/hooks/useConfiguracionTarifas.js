import { useEffect, useState } from 'react';
import { api } from '../services/viajes.api.js';

export function useConfiguracionTarifas({ cabecera, origen, paradas }, idViaje) {
    const [revision, setRevision] = useState(0);
    const [resultado, setResultado] = useState(null);
    const detalles = paradas.filter(p => p.id_gasolinera).flatMap(p => p.productos.map(producto => ({
        id_gasolinera: Number(p.id_gasolinera), id_detalle_viaje: producto.id_detalle_viaje
    })));
    const consulta = cabecera.fecha_inicio && cabecera.id_vehiculo && origen.startsWith('terminal:') && detalles.length
        ? JSON.stringify({
            fecha_inicio: cabecera.fecha_inicio, id_vehiculo: Number(cabecera.id_vehiculo),
            id_terminal: Number(origen.split(':')[1]), detalles
        })
        : null;
    useEffect(() => {
        if (!consulta) return;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const avisos = await api.consultarTarifas(JSON.parse(consulta), idViaje, controller.signal);
                if (!controller.signal.aborted) setResultado({ consulta, revision, avisos });
            } catch (error) {
                if (!controller.signal.aborted) setResultado({ consulta, revision, error: error.message });
            }
        }, 200);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [consulta, idViaje, revision]);
    const actual = consulta && resultado?.consulta === consulta && resultado.revision === revision ? resultado : null;
    return { avisos: actual?.avisos ?? [], error: actual?.error, reconsultar: () => setRevision(n => n + 1) };
}
