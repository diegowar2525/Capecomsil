import { useEffect, useState } from 'react';
import { cargarAsignacionChofer } from '../services/asignacion-chofer.api.js';
export function useAsignacionChofer() {
    const [catalogos, setCatalogos] = useState({ vehiculos: [], choferes: [] });
    const [error, setError] = useState('');
    useEffect(() => {
        const abort = new AbortController();
        cargarAsignacionChofer(abort.signal)
            .then((value) => {
                if (!abort.signal.aborted) setCatalogos(value);
            })
            .catch((e) => {
                if (!abort.signal.aborted) setError(e.message);
            });
        return () => abort.abort();
    }, []);
    return { catalogos, error };
}
