import { PanelInforme } from '../../../components/PanelInforme/PanelInforme.jsx';
import { useEffect, useRef } from 'react';
import { importeVisual, ingresoVisual, salidaVisual } from '../../../domain/importeVisual.js';
import { nombreMes } from '../../../domain/fechas.js';
import { MensualContenido } from './MensualContenido.jsx';
import { usePaginacionImpresion } from '../hooks/usePaginacionImpresion.js';
import { resultadoOperaciones, totalesFacturacionMensual } from '../domain/resumen.js';

function EncabezadoMes({ mes, print = false }) {
    const Encabezado = print ? 'header' : 'summary';
    const Titulo = print ? 'h2' : 'strong';
    const ingresos = totalesFacturacionMensual(mes).total_cobrable;
    return <Encabezado className="resumen-encabezado-mes">
        <Titulo>{nombreMes(mes.mes)}</Titulo>
        <span>Ingresos <b>{ingresoVisual(ingresos)}</b></span>
        <span>Costos y gastos <b>{salidaVisual(mes.total_costos)}</b></span>
        <span>Resultado <b>{importeVisual(resultadoOperaciones(ingresos, mes.total_costos))}</b></span>
    </Encabezado>;
}

export function PeriodoContenido({ data, print = false, mesDetalle, refresh }) {
    const informe = useRef(null);
    useEffect(() => {
        if (mesDetalle && !print) informe.current.querySelector('details[open] > summary')?.focus();
    }, [mesDetalle, print]);
    usePaginacionImpresion(informe, data, print);
    return <div ref={informe} className={print ? 'resumen-periodo-print' : 'resumen-periodo'}>
        {data.meses.map(mes => print ? <section className="resumen-mes-impreso" key={mes.mes}>
            <div className="resumen-mes-contenido-impreso">
                <MensualContenido data={mes} compact encabezado={<EncabezadoMes mes={mes} print />} />
            </div>
        </section> : <PanelInforme as="details" className="resumen-mes-detalle" key={mes.mes}
            open={mes.mes === mesDetalle || undefined}>
            <EncabezadoMes mes={mes} />
            <div className="informe-contenido"><MensualContenido data={mes} refresh={refresh} /></div>
        </PanelInforme>)}
    </div>;
}
