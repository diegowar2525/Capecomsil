import { useEffect, useState } from 'react';
import {
    listarCombustible,
    listarMovimientosCombustible
} from '../services/combustible.api.js';
function useConsultaCombustible(id, enabled) {
    const [result, setResult] = useState(null);
    const [version, setVersion] = useState(0);
    const current = result?.id === id && result?.version === version;
    useEffect(() => {
        if (!enabled) return;
        const abort = new AbortController();
        const consulta =
            id == null
                ? listarCombustible(abort.signal)
                : listarMovimientosCombustible(id, abort.signal);
        consulta
            .then((data) => {
                if (!abort.signal.aborted)
                    setResult({ id, version, data, error: '' });
            })
            .catch((e) => {
                if (!abort.signal.aborted)
                    setResult({ id, version, data: [], error: e.message });
            });
        return () => abort.abort();
    }, [id, enabled, version]);
    return {
        data: enabled && result?.id === id ? result.data : [],
        error: enabled && current ? result.error : '',
        loading: enabled && !current,
        recargar: () => setVersion((v) => v + 1)
    };
}
export const useCombustible = (enabled) =>
    useConsultaCombustible(null, enabled);
export const useMovimientosCombustible = (id) =>
    useConsultaCombustible(id, true);
