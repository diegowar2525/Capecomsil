import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { ConsultaImpresion } from '../../../components/InformeImpresion/ConsultaImpresion.jsx';
import { columns } from '../remuneraciones-chofer.columns.js';
import { totalesConsulta } from '../../informes/domain/consulta-totales.js';
import { formatearColumnaInforme } from '../../informes/domain/consulta-formatos.js';
import { useEffect, useState } from 'react';
import { api } from '../services/remuneraciones-chofer.api.js';

const dinero = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
const printColumns = columns.filter(column => column.table !== false).map(column =>
    ['total', 'costo_asignado', 'costo_sin_asignar'].includes(column.key)
        ? { ...column, numeric: true, format: value => dinero.format(Number(value ?? 0)) }
        : formatearColumnaInforme(column));

export function RemuneracionesResumen({ params, options, data = [], loading, error }) {
    const [cobertura, setCobertura] = useState(null);
    const [fallo, setFallo] = useState('');
    useEffect(() => {
        const abort = new AbortController();
        api.cobertura(params, abort.signal).then(value => { if (!abort.signal.aborted) { setCobertura(value); setFallo(''); } })
            .catch(error => { if (!abort.signal.aborted) setFallo(error.message); });
        return () => abort.abort();
    }, [params, data]);
    if (loading || error) return null;
    const avisos = <>

        {fallo && <p role="alert">No se pudo comprobar si el período está completo: {fallo}</p>}
        {cobertura?.choferes_sin_fecha > 0 && <NotasDetalle role="alert" texto="Completa la fecha de inicio de trabajo en el catálogo de choferes para activar la generación automática. El total puede estar incompleto." />}
        {cobertura?.dias_pendientes > 0 && <NotasDetalle role="alert" items={[<>Hay {cobertura.dias_pendientes} días pendientes de generar. El total es parcial. Comprueba que exista configuración de remuneración vigente para esas fechas; el sistema los completará en el próximo ciclo.</>]} />}
        {cobertura && params.fecha_hasta > cobertura.hasta_procesable && <NotasDetalle items={[<>La generación automática cubre hasta {cobertura.hasta_procesable}. Los días posteriores aún no están completos.</>]} />}
    </>;
    const chofer = options?.id_chofer?.find(item => String(item.value) === String(params.id_chofer))?.label
        ?? data[0]?.nombre_chofer ?? 'No disponible';
    return <section className="remuneraciones-resumen" aria-label="Resumen del período">
        <ConsultaImpresion title="Remuneraciones de choferes" subtitle={`${params.fecha_desde} — ${params.fecha_hasta}`}
            criteria={params.id_chofer ? `Chofer: ${chofer}` : 'Todos los choferes'}
            columns={printColumns} rows={data} totals={totalesConsulta('remuneraciones', data)}
            disabled={loading || Boolean(error) || (!cobertura && !fallo)}
            note={<><NotasDetalle texto="La remuneración total incluye los importes distribuidos en viajes y los que aún no se han distribuido." />{avisos}</>} />
        {avisos}
    </section>;
}
