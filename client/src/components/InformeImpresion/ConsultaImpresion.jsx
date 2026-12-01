import { InformeImpresion, TablaInforme } from './InformeImpresion.jsx';
import { NotasDetalle } from '../NotasDetalle/NotasDetalle.jsx';

export function ConsultaImpresion({ title, subtitle, criteria, note, columns, rows, totals, disabled, children }) {
    const indicadores = columns.filter(column => totals?.[column.key] != null);
    return <InformeImpresion inlineHeading orientation="landscape" title={title} subtitle={subtitle}
        generatedAt={new Date().toLocaleString('sv-SE', { timeZone: 'America/Guayaquil' })} disabled={disabled}>
        <div className="consulta-impresion">
            <p className="consulta-criterios">{criteria || 'Todos los registros del período'}</p>
            <div className="resumen-kpis">
                <div className="resumen-kpi"><span>Registros</span><strong>{rows.length}</strong></div>
                {indicadores.map(column => <div className="resumen-kpi" key={column.key}>
                    <span>{column.label}</span><strong>{column.format ? column.format(totals[column.key], totals) : totals[column.key]}</strong>
                </div>)}
            </div>
            <h2>Detalle de resultados</h2>
            <TablaInforme columns={columns} rows={rows} totals={totals} />
            {children}
            {note && (typeof note === 'string' ? <NotasDetalle texto={note} /> : note)}
        </div>
    </InformeImpresion>;
}
