import { IndicadorCarga } from '../../components/IndicadorCarga/IndicadorCarga.jsx';
import { useState } from 'react';
import { PageHeader } from '../../components/PageHeader/PageHeader.jsx';
import { FiltrosRangoMes } from '../../components/FormField/FiltrosRangoMes.jsx';
import { mesActual, mostrarPeriodoMensual } from '../../domain/fechas.js';
import { useResumen } from '../../hooks/useResumen.js';
import { IndicadoresDashboard } from './components/IndicadoresDashboard.jsx';
import { Composicion, Saldos } from './components/GraficosDashboard.jsx';
import { TendenciaDashboard } from './components/TendenciaDashboard.jsx';
import { consolidarCostos } from './domain/tendencia.js';

export function DashboardPage() {
    const actual = mesActual();
    const [year, month] = actual.split('-').map(Number);
    const [desde, setDesde] = useState(() => new Date(Date.UTC(year, month - 6, 1)).toISOString().slice(0, 7));
    const [hasta, setHasta] = useState(actual);
    const evolucion = useResumen('mensual', desde, hasta);
    const cuentas = useResumen('cuentas', desde, hasta);
    const periodo = mostrarPeriodoMensual(desde, hasta);
    const meses = evolucion.data?.meses ?? [];
    const clientes = cuentas.data?.clientes;
    return <section className="dashboard-page">
        <div className="dashboard-cabecera">
            <PageHeader title="Panel de inicio" subtitle="Resultados, flujo de caja y cuentas por cobrar" />
            <FiltrosRangoMes desde={desde} hasta={hasta} onDesde={setDesde} onHasta={setHasta} max={actual} />
        </div>
        {evolucion.loading && <IndicadorCarga etiqueta="Cargando indicadores…" />}
        {evolucion.error && <p role="alert">{evolucion.error}</p>}
        {evolucion.data && <IndicadoresDashboard meses={meses} totales={evolucion.data.totales}
            clientes={clientes} mesEnCurso={actual} />}
        <div className="dashboard-graficos">
            <section className="dashboard-panel dashboard-evolucion">
                <header className="dashboard-panel-encabezado">
                    <h2>Evolución mensual</h2>
                    <p>{periodo} · USD</p>
                </header>
                {evolucion.data && <TendenciaDashboard meses={meses} mesEnCurso={actual} />}
            </section>
            <section className="dashboard-panel">
                <header className="dashboard-panel-encabezado">
                    <h2>Clientes con mayor saldo pendiente</h2>
                    <p>Saldo actual de facturas emitidas en {periodo}</p>
                </header>
                {cuentas.loading && <IndicadorCarga etiqueta="Cargando saldos…" />}
                {cuentas.error && !evolucion.error && <p role="alert">{cuentas.error}</p>}
                {clientes && <Saldos clientes={clientes} desde={desde} hasta={hasta} />}
            </section>
            <section className="dashboard-panel">
                <header className="dashboard-panel-encabezado">
                    <h2>Costos y gastos</h2>
                    <p>{periodo}</p>
                </header>
                {evolucion.data && <Composicion conceptos={consolidarCostos(meses)} />}
            </section>
        </div>
    </section>;
}
