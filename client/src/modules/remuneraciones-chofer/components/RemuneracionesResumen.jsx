import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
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
        {cobertura?.choferes_sin_fecha > 0 && <NotasDetalle role="alert" texto="Completa la fecha de inicio de trabajo en el catálogo de choferes para activar la generación automática. El total puede estar incompleto." />}
        {cobertura?.dias_pendientes > 0 && <NotasDetalle role="alert" items={[<>Hay {cobertura.dias_pendientes} días pendientes de generar. El total es parcial. Comprueba que exista configuración de remuneración vigente para esas fechas; el sistema los completará en el próximo ciclo.</>]} />}
        {cobertura && params.fecha_hasta > cobertura.hasta_procesable && <NotasDetalle items={[<>La generación automática cubre hasta {cobertura.hasta_procesable}. Los días posteriores aún no están completos.</>]} />}
    </>;
    return <CostosChoferResumen tipo="remuneraciones" params={params} options={options} data={data}
        loading={loading} error={error} avisos={avisos} printDisabled={!cobertura && !fallo} />;
}
