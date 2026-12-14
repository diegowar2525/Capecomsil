import { CostosChoferResumen } from '../../informes/components/CostosChoferResumen.jsx';
import { useEffect, useState } from 'react';
import { api } from '../services/remuneraciones-chofer.api.js';

export function RemuneracionesResumen({ params, options, data = [], loading, error }) {
    const [cobertura, setCobertura] = useState(null);
    const [fallo, setFallo] = useState('');
    useEffect(() => {
        const abort = new AbortController();
        api.cobertura(params, abort.signal).then(value => { if (!abort.signal.aborted) { setCobertura(value); setFallo(''); } })
            .catch(error => { if (!abort.signal.aborted) setFallo(error.message); });
        return () => abort.abort();
    }, [params, data]);

    const avisos = <>

        {fallo && <p role="alert">No se pudo comprobar si el período está completo: {fallo}</p>}
        {cobertura?.choferes_sin_fecha > 0 && <p role="alert">Completa la fecha de inicio de trabajo de los choferes para obtener el total completo.</p>}
        {cobertura?.dias_pendientes > 0 && <p role="alert">El total es parcial. Días pendientes de generar: {cobertura.dias_pendientes}.</p>}
        {cobertura && params.fecha_hasta > cobertura.hasta_procesable && <p role="status">La generación automática todavía no cubre todo el período seleccionado.</p>}
    </>;
    return <CostosChoferResumen tipo="remuneraciones" params={params} options={options} data={data}
        loading={loading} error={error} avisos={avisos} printDisabled={!cobertura && !fallo} />;
}
