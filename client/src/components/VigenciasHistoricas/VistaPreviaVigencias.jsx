import { CalendarRange, ChartNoAxesCombined, Ticket } from 'lucide-react';
import { FormField } from '../FormField/FormField.jsx';
import { DataTable } from '../DataTable/DataTable.jsx';
import { FormNotice } from '../FormNotice/FormNotice.jsx';
import { NotasDetalle } from '../NotasDetalle/NotasDetalle.jsx';
import { compararIniciosVigencia, instanteCivil, mostrarInstante } from '../../domain/vigencias.js';
import { dinero } from '../../domain/dinero.js';
import { LineaTiempoVigencias } from './LineaTiempoVigencias.jsx';

const monto = v => dinero(Number(v.importe));
export function VistaPreviaVigencias({ vigencias, vista, fecha, editable, cargando, error, comparacion }) {
    const minuto = fecha.length === 16 ? `${fecha}:00` : fecha;
    const referencia = instanteCivil(minuto);
    const propuestas = vista?.despues ?? vigencias;
    const aplicable = referencia && propuestas.find(v => v.desde <= referencia && (v.hasta === null || referencia < v.hasta));
    const formatoValor = comparacion.formatoValor ?? monto;
    const adicionales = comparacion.adicionales ?? [];
    const historial = vigencias.toSorted((a, b) => compararIniciosVigencia(b.desde, a.desde));
    return <section className="vigencias-historicas-previa catalogo-form-panel" aria-label="Vista previa de la vigencia">
        <header className="catalogo-form-panel-header"><ChartNoAxesCombined size={19} aria-hidden="true" /><h3>Línea de tiempo</h3></header>
        <div className="catalogo-form-panel-body">
        <FormField name="fecha_simulada" label="Fecha y hora de consulta (Ecuador)"
            value={mostrarInstante(referencia)} disabled />
        {referencia && <LineaTiempoVigencias antes={vigencias} despues={vista?.despues} propuesta={vista?.propuesta}
            fecha={referencia.slice(0, 10)} formatoValor={formatoValor} />}
        {error && <FormNotice variant="error">{error}</FormNotice>}
        {editable && !vista && !error && <FormNotice>{cargando ? 'Actualizando vista previa…' : 'Completa las fechas y el importe para ver la propuesta.'}</FormNotice>}
        {vista && <>
            <div className="vigencias-historicas-resumen" aria-label="Resultado de la vista previa">
                <section className="vigencias-historicas-periodo">
                    <h4><CalendarRange size={18} aria-hidden="true" />Período propuesto</h4>
                    <dl>
                        <div><dt>Desde</dt><dd>{mostrarInstante(vista.propuesta.desde)}</dd></div>
                        <div><dt>Hasta</dt><dd>{vista.propuesta.hasta ? mostrarInstante(vista.propuesta.hasta) : 'Sin fecha de fin'}</dd></div>
                    </dl>
                </section>
                <section className="vigencias-historicas-pendiente">
                    <h4><Ticket size={18} aria-hidden="true" />{comparacion.pendiente}</h4>
                    <p>{comparacion.etiquetaValor ?? 'Importe a la hora consultada'}</p>
                    <strong>{aplicable ? formatoValor(aplicable) : 'Sin vigencia'}</strong>
                    {aplicable && adicionales.map(campo => <p key={campo.key}>{campo.label} · {campo.render(aplicable)}</p>)}
                </section>
            </div>
            <details>
                <summary>{comparacion.guardados} ({vista.impactos.length})</summary>
                <NotasDetalle items={[comparacion.nota]} />
                <DataTable columns={comparacion.columnas} data={vista.impactos} rowKey={comparacion.rowKey} emptyMessage={comparacion.vacio} />
            </details>
        </>}
        <details>
            <summary>{comparacion.historial} ({vigencias.length})</summary>
            <DataTable data={historial} rowKey="id" emptyMessage={comparacion.sinVigencias}
                columns={[
                    { key: 'desde', label: 'Desde', render: row => mostrarInstante(row.desde) },
                    { key: 'hasta', label: 'Hasta', render: row => row.hasta ? mostrarInstante(row.hasta) : 'Sin fecha de fin' },
                    { key: 'importe', label: comparacion.etiquetaValor ?? 'Importe', numeric: comparacion.valorNumerico !== false, render: formatoValor },
                    ...adicionales
                ]} />
        </details>
        </div>
    </section>;
}
