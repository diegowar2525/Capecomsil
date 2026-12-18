import { useEffect, useRef } from 'react';
import { importeVisual, ingresoVisual, salidaVisual } from '../../../domain/importeVisual.js';
import { nombreMes } from '../../../domain/fechas.js';
import { MensualContenido } from './MensualContenido.jsx';
import { usePaginacionImpresion } from '../hooks/usePaginacionImpresion.js';
import { resultadoOperaciones, totalesFacturacionMensual } from '../domain/resumen.js';

export function PeriodoContenido({ data, print = false, mesDetalle }) {
    const informe = useRef(null);
    useEffect(() => {
        if (mesDetalle && !print) informe.current.querySelector('details[open] > summary')?.focus();
    }, [mesDetalle, print]);
    usePaginacionImpresion(informe, data, print);
    return <div ref={informe} className={print ? 'resumen-periodo-print' : 'resumen-periodo'}>
        {data.meses.map(mes => print ? <section className="resumen-mes-impreso" key={mes.mes}>
            <div className="resumen-mes-contenido-impreso">
                <MensualContenido data={mes} compact />
            </div>
        </section> : <details className="resumen-panel resumen-mes-detalle" key={mes.mes}
            open={mes.mes === mesDetalle || undefined}>
            <summary>
                <strong>{nombreMes(mes.mes)}</strong>
                <span>Ingresos <b>{ingresoVisual(totalesFacturacionMensual(mes).total_cobrable)}</b></span>
                <span>Costos y gastos <b>{salidaVisual(mes.total_costos)}</b></span>
                <span>Resultado <b>{importeVisual(resultadoOperaciones(totalesFacturacionMensual(mes).total_cobrable, mes.total_costos))}</b></span>
            </summary>
            <div className="resumen-mes-contenido"><MensualContenido data={mes} /></div>
        </details>)}
    </div>;
}
