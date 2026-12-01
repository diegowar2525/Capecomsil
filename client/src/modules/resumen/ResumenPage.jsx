
import { periodoDesdeHash } from '../../domain/atajosResumen.js';
import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { PageHeader } from '../../components/PageHeader/PageHeader.jsx';
import { InformeImpresion } from '../../components/InformeImpresion/InformeImpresion.jsx';
import { PeriodoContenido, CuentasContenido } from './components/ResumenContenido.jsx';
import { mesActual, nombreMes } from './domain/resumen.js';
import { useResumen } from './hooks/useResumen.js';

function VistaResumen({ view, desde, hasta, onDesde, onHasta }) {
    const { data, error, loading, refresh } = useResumen(view, desde, hasta);
    const monthly = view === 'mensual';
    const title = monthly ? 'Resumen por período' : 'Cuentas por cobrar';
    const subtitle = (monthly ? '' : 'Facturas emitidas: ') + [...new Set([desde, hasta].filter(Boolean))].map(nombreMes).join(' — ') + (monthly ? '' : ' · saldo actual');
    return <div>
        <div className="resumen-toolbar">
            <label className="resumen-mes">
                Desde el mes
                <input type="month" min="1900-01" max="2199-12" value={desde}
                    onChange={event => onDesde(event.target.value)} />
            </label>
            <label className="resumen-mes">Hasta el mes
                <input type="month" min="1900-01" max="2199-12" value={hasta}
                    onChange={event => onHasta(event.target.value)} />
            </label>
            <div className="resumen-toolbar-actions">
                <button type="button" className="btn btn-outline" onClick={refresh} disabled={loading}>
                    <RefreshCw size={16} aria-hidden="true" />Actualizar
                </button>
                <InformeImpresion inlineHeading orientation="landscape" title={title} subtitle={subtitle} generatedAt={data?.generado_en}
                    disabled={loading || !data || Boolean(error)}>
                    {data && (monthly ? <PeriodoContenido data={data} print /> : <CuentasContenido data={data} print desde={desde} hasta={hasta} />)}
                </InformeImpresion>
            </div>
        </div>
        {loading && <p role="status">Cargando resumen…</p>}
        {error && <p role="alert" className="resumen-aviso">{error}</p>}
        {!loading && !error && data && (monthly ? <PeriodoContenido data={data} />
            : <CuentasContenido data={data} desde={desde} hasta={hasta} />)}
        {data && !loading && !error && <p className="resumen-actualizado">
            Actualizado: {data.generado_en.replace('T', ' · ')} · Ecuador. En la ventana de impresión puedes elegir «Guardar como PDF».
        </p>}
    </div>;
}
export function ResumenPage() {
    const periodo = periodoDesdeHash();
    const [view, setView] = useState(periodo?.cuentas ? 'cuentas' : 'mensual');
    const [desde, setDesde] = useState(() => periodo?.mes ?? mesActual());
    const [hasta, setHasta] = useState(() => periodo?.mes ?? mesActual());
    return <section className="resumen-page">
        <PageHeader title="Resumen" subtitle="Ingresos por viajes, costos y cuentas pendientes de Capecomsil" />
        <div className="resumen-tabs" aria-label="Vistas del resumen">
            {[['mensual', 'Resumen por período'], ['cuentas', 'Cuentas por cobrar']].map(([id, label]) =>
                <button type="button" key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}
        </div>
        <VistaResumen key={view + desde + hasta} view={view}
            desde={desde} hasta={hasta} onDesde={setDesde} onHasta={setHasta} />
    </section>;
}
