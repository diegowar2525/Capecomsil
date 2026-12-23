import { useEffect, useState } from 'react';
import { api } from '../services/viajes.api.js';
import { punto } from '../domain/recorrido.js';

export function usePartida({ id_vehiculo, fecha_inicio }, inicial, editando) {
    const [respuesta, setRespuesta] = useState(null);
    const [manual, setManual] = useState(editando ? inicial : null);
    const clave = !editando && id_vehiculo ? id_vehiculo + '/' + fecha_inicio : '';
    useEffect(() => {
        if (!clave) return;
        const controller = new AbortController();
        api.ultimaUbicacion(id_vehiculo, fecha_inicio, controller.signal).then(({ ubicacion }) => {
            if (!controller.signal.aborted) setRespuesta({ clave, ubicacion });
        }).catch(() => {
            if (!controller.signal.aborted) setRespuesta({ clave, error: true });
        });
        return () => {
            controller.abort();
            setRespuesta(null);
        };
    }, [clave, id_vehiculo, fecha_inicio]);

    const actual = respuesta?.clave === clave ? respuesta : null;
    const ultima = actual?.ubicacion;
    const sugerida = ultima ? punto(ultima.id_terminal_destino ? 'terminal' : 'gasolinera',
        ultima.id_terminal_destino ?? ultima.id_gasolinera_destino) : '';
    const cargando = Boolean(clave && !actual);
    const aviso = cargando ? 'Consultando el último viaje…'
        : actual?.error ? 'No se pudo consultar el último viaje. Indica el punto de partida.'
        : ultima ? `Viaje ${ultima.id_viaje} del ${ultima.fecha.split('-').reverse().join('/')}. Último destino: ${ultima.nombre}. ${fecha_inicio ? 'Puedes cambiar la salida para este viaje.' : 'Al elegir la fecha se comprobará la salida.'}`
        : clave ? 'Sin viajes anteriores. Si salió de otro lugar, selecciona el punto de partida.' : '';
    return { partida: manual ?? sugerida, setPartida: setManual, cargando, aviso,
        requierePartida: Boolean(actual?.error) };
}
