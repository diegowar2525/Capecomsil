import { IndicadorCarga } from '../../components/IndicadorCarga/IndicadorCarga.jsx';

import { limitesMes, periodoDesdeHash } from '../../domain/atajosResumen.js';
import { useId, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { PageHeader } from '../../components/PageHeader/PageHeader.jsx';
import { InformeImpresion } from '../../components/InformeImpresion/InformeImpresion.jsx';
import { PeriodoContenido } from './components/PeriodoContenido.jsx';
import { ConsolidadoContenido } from './components/ConsolidadoContenido.jsx';
import { CuentasContenido } from './components/CuentasContenido.jsx';
import { estadosCobro, filtrarCuentas } from './domain/resumen.js';
import { mesActual, mostrarPeriodoMensual } from '../../domain/fechas.js';
import { useResumen } from '../../hooks/useResumen.js';
import { FiltrosRangoMes } from '../../components/FormField/FiltrosRangoMes.jsx';
import { SelectField } from '../../components/FormField/SelectField.jsx';

function VistaResumen({ view, desde, hasta, onDesde, onHasta, cliente, onCliente, estado, onEstado, consolidado, mesDetalle, onVerMes }) {
    const { data: resumen, error, loading, refresh } = useResumen(view, desde, hasta);
    const id = useId();
    const monthly = view === 'mensual';
    const data = monthly ? resumen : filtrarCuentas(resumen, cliente.id, estado);
    const opciones = new Map((resumen?.clientes ?? []).map(row => [String(row.id_empresa), row.empresa]));
    if (cliente.id && !opciones.has(cliente.id)) opciones.set(cliente.id, cliente.nombre);
    const title = monthly ? (consolidado ? 'Consolidado' : 'Resumen por período') : 'Cuentas por cobrar';
    const periodo = mostrarPeriodoMensual(desde, hasta);
    const subtitle = monthly ? periodo : `Período del servicio: ${periodo} · ${cliente.nombre || 'Todos los clientes'} · ${estadosCobro[estado]}`;
    const contenido = print => monthly
        ? (consolidado ? <ConsolidadoContenido data={data} onVerMes={print ? undefined : onVerMes} />
            : <PeriodoContenido refresh={refresh} data={data} print={print} mesDetalle={mesDetalle} />)
        : <CuentasContenido data={data} periodo={print ? undefined : periodo} />;
    return <div>
        <div className="resumen-toolbar resumen-filtros">
            <FiltrosRangoMes desde={desde} hasta={hasta} onDesde={onDesde} onHasta={onHasta} />
            {!monthly && <div className="resumen-filtros-cobro" role="group" aria-label="Filtros de cobro">
                <div className="resumen-mes">
                    <label htmlFor={`${id}-cliente`}>Cliente</label>
                    <SelectField id={`${id}-cliente`} label="Cliente" searchable emptyLabel="Todos los clientes"
                        options={Array.from(opciones, ([value, label]) => ({ value, label }))} value={cliente.id}
                        onChange={event => onCliente({ id: event.target.value, nombre: opciones.get(event.target.value) ?? '' })} />
                </div>
                <div className="resumen-mes">
                    <label htmlFor={`${id}-estado`}>Estado de cobro</label>
                    <SelectField id={`${id}-estado`} label="Estado de cobro" searchable emptyLabel={estadosCobro.todas}
                        options={Object.entries(estadosCobro).filter(([value]) => value !== 'todas').map(([value, label]) => ({ value, label }))}
                        value={estado === 'todas' ? '' : estado} onChange={event => onEstado(event.target.value || 'todas')} />
                </div>
            </div>}
            <div className="resumen-toolbar-actions">
                <button type="button" className="btn-icon btn-icon-refresh" title="Actualizar" aria-label="Actualizar" onClick={refresh} disabled={loading}>
                    <RefreshCw size={18} aria-hidden="true" />
                </button>
                <InformeImpresion inlineHeading orientation="landscape" title={title} subtitle={subtitle} generatedAt={data?.generado_en}
                    disabled={loading || !data || Boolean(error)}>
                    {data && contenido(true)}
                </InformeImpresion>
            </div>
        </div>
        {loading && <IndicadorCarga etiqueta="Cargando resumen…" />}
        {error && <p role="alert" className="resumen-aviso">{error}</p>}
        {!loading && !error && data && contenido(false)}
    </div>;
}
export function ResumenPage({ fixedView }) {
    const periodo = periodoDesdeHash();
    const query = new URLSearchParams(window.location.hash.split('?')[1]);
    const view = fixedView ?? 'mensual';
    const [pestana, setPestana] = useState('mensual');
    const [mesDetalle, setMesDetalle] = useState();
    const [desde, setDesde] = useState(() => limitesMes(query.get('desde')) ? query.get('desde') : periodo?.mes ?? mesActual());
    const [hasta, setHasta] = useState(() => periodo?.mes ?? mesActual());
    const [cliente, setCliente] = useState({ id: query.get('cliente') ?? '', nombre: query.get('nombre') ?? '' });
    const [estado, setEstado] = useState(() => Object.hasOwn(estadosCobro, query.get('estado')) ? query.get('estado') : 'todas');
    return <section className="resumen-page">
        <PageHeader title={view === 'cuentas' ? 'Cuentas por cobrar' : 'Resumen'}
            subtitle={view === 'cuentas' ? 'Facturas, cobros y saldos por período del servicio' : 'Ingresos, costos y resultados del período'}
            tabs={!fixedView && <div className="selector-pestanas" role="group" aria-label="Vistas del resumen">
                {[['mensual', 'Resumen por período'], ['consolidado', 'Consolidado']].map(([id, label]) =>
                    <button type="button" key={id} aria-pressed={pestana === id} onClick={() => { setMesDetalle(undefined); setPestana(id); }}>{label}</button>)}
            </div>} />
        <VistaResumen key={view + desde + hasta} view={view} consolidado={pestana === 'consolidado'} mesDetalle={mesDetalle}
            onVerMes={mes => { setMesDetalle(mes); setPestana('mensual'); }}
            desde={desde} hasta={hasta} onDesde={setDesde} onHasta={setHasta}
            cliente={cliente} onCliente={setCliente} estado={estado} onEstado={setEstado} />
    </section>;
}

export const ResumenPeriodoPage = ResumenPage;
export const CuentasPorCobrarPage = () => <ResumenPage fixedView="cuentas" />;
