
import { useEffect, useState } from 'react';
import { resumenApi } from '../services/resumen.api.js';
import { mesesPeriodo, totalesPeriodo } from '../domain/resumen.js';

export function useResumen(view, desde, hasta) {
    const [state, setState] = useState({ loading: true, data: null, error: '' });
    const [version, setVersion] = useState(0);
    useEffect(() => {
        const abort = new AbortController();
        setState({ loading: true, data: null, error: '' });
        async function cargar() {
            if (view !== 'mensual') {
                mesesPeriodo(desde, hasta);
                return resumenApi.cuentas(abort.signal, desde, hasta);
            }
            const periodo = mesesPeriodo(desde, hasta);
            const meses = [];
            // Carga acotada: no saturar el servidor con todos los meses a la vez.
            for (let i = 0; i < periodo.length; i += 3) {
                if (abort.signal.aborted) return;
                meses.push(...await Promise.all(periodo.slice(i, i + 3).map(async mes =>
                    ({
                        ...await resumenApi.mensual(mes, abort.signal),
                        cobros_pendientes: (await resumenApi.cuentas(abort.signal, mes, mes)).total_pendiente,
                        mes
                    }))));
            }
            return { meses, totales: totalesPeriodo(meses), generado_en: meses.at(-1).generado_en };
        }
        cargar()
            .then(data => { if (!abort.signal.aborted) setState({ loading: false, data, error: '' }); })
            .catch(error => { if (!abort.signal.aborted) setState({ loading: false, data: null, error: error.message }); });
        return () => abort.abort();
    }, [view, desde, hasta, version]);
    return { ...state, refresh: () => setVersion(value => value + 1) };
}
