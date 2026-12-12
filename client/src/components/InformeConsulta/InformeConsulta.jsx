import { useContext } from 'react';
import { createPortal } from 'react-dom';
import { InformeImpresion } from '../InformeImpresion/InformeImpresion.jsx';
import { AccionesInformeContext } from './AccionesInformeContext.js';
import './informe-consulta.css';

// Pantalla e impresión reciben el mismo contenido y conservan sus variantes de presentación.
export function InformeConsulta({ title, periodo, criterios, className = '', printDisabled = false, children }) {
    const printTarget = useContext(AccionesInformeContext);
    const contenido = print => <section className={`consulta-costos-resumen${className ? ` ${className}` : ''} ${print ? 'resumen-periodo-print' : 'resumen-page resumen-panel'}`}>
        {print ? <h2 className="resumen-mes-titulo">{criterios}</h2> :
            <header className="consulta-costos-periodo"><strong>{periodo}</strong><span>{criterios}</span></header>}
        <div className="resumen-mes-contenido">
            {typeof children === 'function' ? children(print) : children}
        </div>
    </section>;
    const printAction = <InformeImpresion title={title} subtitle={periodo} orientation="landscape" inlineHeading
        generatedAt={new Date().toLocaleString('sv-SE', { timeZone: 'America/Guayaquil' })} disabled={printDisabled}>
        {contenido(true)}
    </InformeImpresion>;
    return <>
        {printTarget ? createPortal(printAction, printTarget) :
            <div className="consulta-informe-acciones">{printAction}</div>}
        {contenido(false)}
    </>;
}
