import { useEffect, useState } from 'react';
import { api as peajesApi } from '../../configuraciones-peaje-trayecto/services/configuraciones-peaje-trayecto.api.js';
export function useRecorridoCatalogos(catalogos, puedeConsultar) {
    const [nuevos, setNuevos] = useState([]);
    const [peajes, setPeajes] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [error, setError] = useState('');
    const [version, setVersion] = useState(0);
    useEffect(() => {
        if (!puedeConsultar) return;
        const abort = new AbortController();
        peajesApi.listar(abort.signal).then(rows => {
            if (!abort.signal.aborted) { setPeajes(rows); setLoaded(true); setError(''); }
        }).catch(e => { if (!abort.signal.aborted) setError(e.message); });
        return () => abort.abort();
    }, [puedeConsultar, version]);
    const trayectos = [...(catalogos.trayectos ?? []).filter(t => !nuevos.some(n => n.id_trayecto === t.id_trayecto)), ...nuevos];
    return { catalogos: { ...catalogos, trayectos }, peajes, loaded, error,
        reintentar: () => setVersion(v => v + 1),
        agregarTrayecto: row => setNuevos(items => [...items.filter(t => t.id_trayecto !== row.id_trayecto), row]),
        agregarPeaje: row => setPeajes(items => [...items.filter(p => p.id_configuracion_peaje_trayecto !== row.id_configuracion_peaje_trayecto), row]) };
}
