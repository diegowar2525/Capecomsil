import '../../../styles/modules/consulta-costos.css';
import { Banknote, Receipt, Calculator, Truck, Droplets, CircleAlert, ClipboardList } from 'lucide-react';
import { Kpis } from '../../resumen/components/ResumenContenido.jsx';
import { InformeImpresion, TablaInforme } from '../../../components/InformeImpresion/InformeImpresion.jsx';
import { NotasDetalle } from '../../../components/NotasDetalle/NotasDetalle.jsx';
import { ingresoVisual, salidaVisual, importeVisual } from '../../../domain/importeVisual.js';
import { mostrarFecha } from '../../../domain/fechas.js';
import { columns } from '../produccion.columns.js';
import { matriz, totales } from '../domain/produccion.js';

const title = 'Producción de viajes';
const cantidad = value => value == null ? '—' : Number(value).toLocaleString('es-EC', { maximumFractionDigits: 2 });
const costo = (value, row) => value == null ? '—' : <>{salidaVisual(value)}{row.pendientes_estimacion > 0 ? ' *' : ''}</>;
const numeric = (key, label, format = cantidad) => ({ key, label, numeric: true, format });

export function ProduccionResumen({ data, params, options, loading, error }) {
    if (loading) return <p role="status">Cargando…</p>;
    if (error) return <p role="alert">{error}</p>;
    const terminal = Boolean(params.id_terminal);
    const selected = name => options?.[name]?.find(o => String(o.value) === String(params[name]))?.label ?? params[name];
    const criteria = [params.id_vehiculo && 'Placa ' + selected('id_vehiculo'), terminal && 'Terminal: ' + selected('id_terminal')].filter(Boolean).join(' · ') || 'General';
    const periodo = `Del ${mostrarFecha(params.fecha_desde)} al ${mostrarFecha(params.fecha_hasta)}`;
    const totals = totales(data);
    const cruce = matriz(data);
    const matrixColumns = [{ key: 'placa', label: 'Placa' }, ...cruce.terminales.map(([id, label]) => numeric(`terminal_${id}`, label, ingresoVisual)), numeric('ingresos', 'Total', ingresoVisual)];
    const matrixTotals = Object.fromEntries(matrixColumns.slice(1).map(c => [c.key, cruce.rows.reduce((n, r) => n + Math.round(Number(r[c.key]) * 100), 0) / 100]));
    const mainColumns = columns.filter(c => !terminal || !['costo_estimado','margen_estimado'].includes(c.key)).map(c =>
        c.key === 'costo_estimado' ? { ...c, format: costo } : c);
    const items = [
        ['Viajes realizados', totals.viajes], ['Entregas', totals.entregas], ['Galones transportados', cantidad(totals.galones)],
        ['Ingresos por viajes', ingresoVisual(totals.ingresos)],
        ...(!terminal ? [
            ['Costo estimado', costo(totals.costo_estimado, totals)],
            ['Margen estimado', importeVisual(totals.margen_estimado)],
            ['Anulados con costos', totals.anulados ?? 0],
            ['Sin estimación de combustible', totals.pendientes_estimacion ?? 0]
        ] : [])
    ];
    const configuracion = {
        'Viajes realizados': { icon: Truck, color: 'azul' }, 'Entregas': { icon: ClipboardList, color: 'azul' },
        'Galones transportados': { icon: Droplets, color: 'amarillo' }, 'Ingresos por viajes': { icon: Banknote, color: 'verde' },
        'Costo estimado': { icon: Receipt, color: 'naranja' }, 'Margen estimado': { icon: Calculator, color: totals.margen_estimado == null ? 'violeta' : totals.margen_estimado < 0 ? 'rojo' : 'verde' },
        'Anulados con costos': { icon: CircleAlert, color: 'naranja' }, 'Sin estimación de combustible': { icon: CircleAlert, color: totals.pendientes_estimacion ? 'naranja' : 'verde' }
    };
    const notas = [
        'Los ingresos corresponden a viajes registrados, no a facturación ni cobros.',
        ...(terminal ? ['Los costos, anulaciones con costos conservados y margen se omiten al filtrar por terminal: el costo de un viaje no se reparte arbitrariamente entre terminales.'] :
            ['Los viajes anulados con costos conservados no aportan viajes realizados, entregas, galones ni ingresos; sus costos se incluyen en el costo estimado.',
                'El margen se calcula sobre ingresos menos costos estimados; no equivale al resultado mensual.',
                '* indica costo parcial por estimaciones faltantes de combustible. El margen se omite mientras falten estimaciones.']),
        'El porcentaje de ingresos corresponde al conjunto consultado.'
    ];
    const contenido = print => <section className={`consulta-costos-resumen consulta-costos-cuatro ${print ? 'resumen-periodo-print' : 'resumen-page resumen-panel'}`}>
        {print ? <h2 className="resumen-mes-titulo">{criteria}</h2> : <header className="consulta-costos-periodo"><strong>{periodo}</strong><span>{criteria}</span></header>}
        <div className="resumen-mes-contenido">
            <Kpis items={items} configuracion={configuracion} />
            <section className="resumen-panel"><h2>Producción por vehículo</h2><TablaInforme columns={mainColumns} rows={data} totals={totals} /></section>
            {!terminal && totals.anulados > 0 && <section className="resumen-panel"><h2>Costos conservados de viajes anulados</h2>
                <TablaInforme columns={[{ key: 'placa', label: 'Placa' }, numeric('anulados', 'Viajes anulados con costos'), numeric('costo_anulados', 'Costo estimado conservado', (value, row) => costo(value, { pendientes_estimacion: row.pendientes_anulados }))]}
                    rows={data.filter(r => Number(r.anulados) > 0)} totals={totals} />
            </section>}
            <section className="resumen-panel"><h2>Ingresos por placa y terminal</h2><TablaInforme columns={matrixColumns} rows={cruce.rows} totals={matrixTotals} /></section>
            <section className="resumen-panel"><h2>Gasolineras atendidas</h2><TablaInforme columns={[{ key: 'placa', label: 'Placa' }, { key: 'gasolineras', label: 'Gasolineras' }]} rows={data.filter(r => r.entregas > 0)} /></section>
            <NotasDetalle items={notas} />
        </div>
    </section>;
    return <>
        <InformeImpresion title={title} subtitle={periodo} inlineHeading orientation="landscape" generatedAt={new Date().toLocaleString('sv-SE', { timeZone: 'America/Guayaquil' })}>{contenido(true)}</InformeImpresion>
        {contenido(false)}
    </>;
}
