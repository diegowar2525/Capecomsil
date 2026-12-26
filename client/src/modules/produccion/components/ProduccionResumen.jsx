import { PanelInforme } from '../../../components/PanelInforme/PanelInforme.jsx';
import { IndicadorCarga } from '../../../components/IndicadorCarga/IndicadorCarga.jsx';
import { Banknote, Receipt, Calculator, Truck, Droplets, CircleAlert, ClipboardList } from 'lucide-react';
import { Kpis } from '../../../components/Kpis/Kpis.jsx';
import { TablaInforme } from '../../../components/TablaInforme/TablaInforme.jsx';
import { InformeConsulta } from '../../../components/InformeConsulta/InformeConsulta.jsx';
import { ingresoVisual, salidaVisual, importeVisual } from '../../../domain/importeVisual.js';
import { mostrarPeriodoMensual } from '../../../domain/fechas.js';
import { columns } from '../produccion.columns.js';
import { matriz, totales } from '../domain/produccion.js';

const title = 'Producción de viajes';
const cantidad = value => value == null ? '—' : Number(value).toLocaleString('es-EC', { maximumFractionDigits: 2 });
const costo = (value, row) => value == null ? '—' : <>{salidaVisual(value)}{row.pendientes_estimacion > 0 ? ' *' : ''}</>;
const numeric = (key, label, format = cantidad) => ({ key, label, numeric: true, format });

export function ProduccionResumen({ data, params, options, loading, error }) {
    if (loading) return <IndicadorCarga etiqueta="Cargando…" />;
    if (error) return <p role="alert">{error}</p>;
    const terminal = Boolean(params.id_terminal);
    const selected = name => options?.[name]?.find(o => String(o.value) === String(params[name]))?.label ?? params[name];
    const criteria = [params.id_vehiculo && 'Placa ' + selected('id_vehiculo'), terminal && 'Terminal: ' + selected('id_terminal')].filter(Boolean).join(' · ') || 'General';
    const periodo = mostrarPeriodoMensual(params.fecha_desde, params.fecha_hasta);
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
        'Costo estimado': { icon: Receipt, color: 'rojo' }, 'Margen estimado': { icon: Calculator, color: totals.margen_estimado == null ? 'violeta' : totals.margen_estimado < 0 ? 'rojo' : 'verde' },
        'Anulados con costos': { icon: CircleAlert, color: 'naranja' }, 'Sin estimación de combustible': { icon: CircleAlert, color: totals.pendientes_estimacion ? 'naranja' : 'verde' }
    };
    return (
        <InformeConsulta title={title} periodo={periodo} criterios={criteria} className="consulta-costos-cuatro">
            <Kpis items={items} configuracion={configuracion} />
            <PanelInforme title="Producción por vehículo"><TablaInforme columns={mainColumns} rows={data} totals={totals} /></PanelInforme>
            {!terminal && totals.anulados > 0 && <PanelInforme title="Costos conservados de viajes anulados">
                <TablaInforme columns={[{ key: 'placa', label: 'Placa' }, numeric('anulados', 'Viajes anulados con costos'), numeric('costo_anulados', 'Costo estimado conservado', (value, row) => costo(value, { pendientes_estimacion: row.pendientes_anulados }))]}
                    rows={data.filter(r => Number(r.anulados) > 0)} totals={totals} />
            </PanelInforme>}
            <PanelInforme title="Ingresos por placa y terminal"><TablaInforme columns={matrixColumns} rows={cruce.rows} totals={matrixTotals} /></PanelInforme>
            <PanelInforme title="Gasolineras atendidas"><TablaInforme columns={[{ key: 'placa', label: 'Placa' }, { key: 'gasolineras', label: 'Gasolineras' }]} rows={data.filter(r => r.entregas > 0)} /></PanelInforme>
        </InformeConsulta>
    );
}
