import { CalendarRange, ChartNoAxesCombined, Ticket } from 'lucide-react';
import { FormField } from '../../../components/FormField/FormField.jsx';
import { DataTable } from '../../../components/DataTable/DataTable.jsx';
import { FormNotice } from '../../../components/FormNotice/FormNotice.jsx';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { instanteCivil, mostrarInstante } from '../../../domain/vigencias.js';
import { dineroPeaje } from '../domain/peajes.js';
import { LineaTiempoVigencias } from './LineaTiempoVigencias.jsx';

const monto = valor => valor == null ? 'Sin vigencia' : dineroPeaje(valor);
const columnas = [
    { key: 'id_viaje', label: 'Viaje' }, { key: 'fecha', label: 'Fecha' }, { key: 'chofer', label: 'Chofer' },
    { key: 'guardado', label: 'Guardado', numeric: true, render: row => monto(row.guardado) },
    { key: 'propuesto', label: 'Según propuesta', numeric: true, render: row => monto(row.propuesto) }
];

export function VistaPreviaVigencias({ vigencias, vista, fecha, editable, cargando, error }) {
    const minuto = fecha.length === 16 ? `${fecha}:00` : fecha;
    const referencia = instanteCivil(minuto);
    const propuestas = vista?.despues ?? vigencias;
    const importe = referencia && propuestas.find(v => v.desde <= referencia && (v.hasta === null || referencia < v.hasta))?.importe;
    return <section className="vigencias-trayecto-previa catalogo-form-panel" aria-label="Vista previa de la vigencia">
        <header className="catalogo-form-panel-header"><ChartNoAxesCombined size={19} aria-hidden="true" /><h3>Línea de tiempo</h3></header>
        <div className="catalogo-form-panel-body">
        <FormField name="fecha_simulada" label="Fecha y hora de consulta (Ecuador)"
            value={mostrarInstante(referencia)} disabled />
        {referencia && <LineaTiempoVigencias antes={vigencias} despues={vista?.despues} propuesta={vista?.propuesta} fecha={referencia.slice(0, 10)} />}
        {error && <FormNotice variant="error">{error}</FormNotice>}
        {editable && !vista && !error && <FormNotice>{cargando ? 'Actualizando vista previa…' : 'Completa las fechas y el importe para ver la propuesta.'}</FormNotice>}
        {vista && <>
            <div className="vigencias-trayecto-resumen" aria-label="Resultado de la vista previa">
                <section className="vigencias-trayecto-periodo">
                    <h4><CalendarRange size={18} aria-hidden="true" />Período propuesto</h4>
                    <dl>
                        <div><dt>Desde</dt><dd>{mostrarInstante(vista.propuesta.desde)}</dd></div>
                        <div><dt>Hasta</dt><dd>{vista.propuesta.hasta ? mostrarInstante(vista.propuesta.hasta) : 'Sin fecha de fin'}</dd></div>
                    </dl>
                </section>
                <section className="vigencias-trayecto-pendiente">
                    <h4><Ticket size={18} aria-hidden="true" />Viaje pendiente</h4>
                    <p>Importe a la hora consultada</p>
                    <strong>{monto(importe)}</strong>
                </section>
            </div>
            <details>
                <summary>Comparar viajes guardados ({vista.impactos.length})</summary>
                <NotasDetalle items={['Los viajes guardados conservan sus importes al aplicar esta vigencia.']} />
                <DataTable columns={columnas} data={vista.impactos} rowKey="id_viaje" emptyMessage="La propuesta no cambia ningún importe de los viajes guardados." />
            </details>
        </>}
        <details>
            <summary>Vigencias del trayecto ({vigencias.length})</summary>
            <DataTable data={vigencias} rowKey="id" emptyMessage="El trayecto todavía no tiene vigencias para este concepto."
                columns={[
                    { key: 'desde', label: 'Desde', render: row => mostrarInstante(row.desde) },
                    { key: 'hasta', label: 'Hasta', render: row => row.hasta ? mostrarInstante(row.hasta) : 'Sin fecha de fin' },
                    { key: 'importe', label: 'Importe', numeric: true, render: row => monto(row.importe) }
                ]} />
        </details>
        </div>
    </section>;
}
