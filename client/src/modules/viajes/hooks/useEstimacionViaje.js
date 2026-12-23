import { useEffect, useState } from 'react';
import { api } from '../services/viajes.api.js';

export function useEstimacionViaje({ cabecera, paradas, recorrido }, idViaje) {
    const [revision, setRevision] = useState(0);
    const [resultado, setResultado] = useState(null);
    const completo = recorrido.length > 0 && recorrido.every(tramo => !tramo.error);
    const consulta = cabecera.fecha_inicio && cabecera.id_vehiculo ? JSON.stringify({
        fecha_inicio: cabecera.fecha_inicio,
        id_vehiculo: Number(cabecera.id_vehiculo),
        id_chofer: cabecera.id_chofer || null,
        id_gasolineras: completo ? paradas.map(({ id_gasolinera }) => Number(id_gasolinera)) : [],
        tramos: completo ? recorrido.map(({ orden, id_trayecto }) => ({ orden, id_trayecto })) : []
    }) : null;

    useEffect(() => {
        if (!consulta) return;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const data = await api.estimarCostos(JSON.parse(consulta), idViaje, controller.signal);
                if (!controller.signal.aborted) setResultado({ consulta, revision, data });
            } catch (error) {
                if (!controller.signal.aborted) setResultado({ consulta, revision, error: error.message });
            }
        }, 200);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [consulta, idViaje, revision]);

    const actual = resultado?.consulta === consulta && resultado?.revision === revision ? resultado : null;
    return {
        data: actual?.data,
        error: actual?.error,
        cargando: Boolean(consulta && !actual),
        listo: Boolean(consulta),
        reconsultar: () => setRevision(n => n + 1)
    };
}
