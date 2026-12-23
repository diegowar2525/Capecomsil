import { IndicadorCarga } from '../../components/IndicadorCarga/IndicadorCarga.jsx';
import { camposPeriodo } from '../../domain/campos-periodo.js';
import { ClipboardList, Calculator, Receipt, CircleAlert } from 'lucide-react';
import { Kpis } from '../../components/Kpis/Kpis.jsx';
import { mostrarPeriodoMensual } from '../../domain/fechas.js';
import { ConsultaCatalogo } from '../../components/CatalogoConectado/ConsultaCatalogo.jsx';
import { TablaInforme } from '../../components/InformeImpresion/InformeImpresion.jsx';
import { InformeConsulta } from '../../components/InformeConsulta/InformeConsulta.jsx';
import { dinero } from '../../domain/dinero.js';
import { diferenciaCostoVisual } from './domain/diferencia-costo-visual.js';
import { consolidarCostos, conceptosCosto, desglosarConcepto } from './domain/costos-consolidados.js';
import { cargarOpciones, consultaUrl } from '../../services/consultas.api.js';
import { requestJson } from '../../services/http.js';
import { Choferes, ConciliacionCostos } from './ConciliacionCostos.jsx';
import { enlaceMes } from '../../domain/atajosResumen.js';

const title = 'Consulta de costos operativos';
const subtitle = 'Costos consolidados por concepto, vehículo y chofer durante el período seleccionado.';
const fields = [
    ...camposPeriodo,
    { name: 'id_vehiculo', label: 'Vehículo (opcional)', type: 'select', source: 'id_vehiculo' },
    { name: 'id_chofer', label: 'Chofer (opcional)', type: 'select', source: 'id_chofer' },
    { name: 'concepto', label: 'Concepto (opcional)', type: 'select',
        options: Object.entries(conceptosCosto).map(([value, label]) => ({ value, label })) }
];

const formato = cell => cell?.valor == null ? '—' : dinero(cell.valor) + (cell.parcial ? ' *' : '');
const monto = (key, label) => ({ key, label, numeric: true, format: formato });
const columnasConcepto = [
    { key: 'concepto', label: 'Concepto' },
    monto('estimado', 'Estimado'),
    monto('importe_real', 'Registrado'),
    { key: 'diferencia', label: 'Diferencia', numeric: true, format: diferenciaCostoVisual }
];
const columnasVehiculo = [
    { key: 'etiqueta', label: 'Vehículo' },
    ...['COMBUSTIBLE', 'PEAJE', 'MANTENIMIENTO', 'REPARACION', 'ADICIONAL'].map(key => monto(key, conceptosCosto[key])),
    monto('total', 'Total conocido')
];


function Resultados({ resumen, detalle, concepto, print, filas, meses, params }) {
    const { conceptos, vehiculos } = resumen;
    const total = conceptos.totals;
    const especificas = detalle && [
        { key: 'etiqueta', label: detalle.porChofer ? 'Chofer' : 'Vehículo' },
        { key: 'registros', label: detalle.porChofer ? 'Días registrados' : 'Registros', numeric: true },
        ...columnasConcepto.slice(1),
        ...(concepto === 'VIATICO' || concepto === 'PEAJE' ? [{ key: 'pendientes', label: 'Pendientes de resolver', numeric: true }] : [])
    ];
    return (
        <>
            {concepto!=='REMUNERACION' && <Kpis configuracion={{
                'Costos consultados': { icon: ClipboardList, color: 'azul' },
                'Estimado conocido': { icon: Calculator, color: 'violeta' },
                'Registrado': { icon: Receipt, color: 'rojo' },
                'Diferencia': { icon: Calculator, color: total.diferencia == null ? 'violeta' : total.diferencia > 0 ? 'rojo' : total.diferencia < 0 ? 'verde' : 'violeta' },
                'Sin importe real conocido': { icon: CircleAlert, color: total.importe_real.desconocidos > 0 ? 'naranja' : 'verde' },
                'Costos por resolver': { icon: ClipboardList, color: total.pendientes > 0 ? 'rojo' : 'verde' }
            }} items={[
                ['Costos consultados', total.registros],
                ['Estimado conocido', formato(total.estimado)],
                ['Registrado', formato(total.importe_real)],
                ['Diferencia', diferenciaCostoVisual(total.diferencia, total)],
                ['Sin importe real conocido', total.importe_real.desconocidos],
                ['Costos por resolver', total.pendientes]
            ]} />}
            {(!concepto || concepto==='COMBUSTIBLE') && <p>
                El estimado corresponde a los viajes. El adquirido incluye compras históricas y abastecimientos.
                {params.id_chofer ? ' Las compras se registran por vehículo y no se distribuyen por chofer.' :
                    !print && <a className="consulta-costos-combustible" href={enlaceMes('/consulta-combustible',params.fecha_desde.slice(0,7),
                        {hasta:params.fecha_hasta.slice(0,7),vehiculo:params.id_vehiculo||''})}>Ver detalle de combustible</a>}
            </p>}
            {params.id_vehiculo && <p>Los importes diarios de cada chofer corresponden al día completo en que utilizó el vehículo.</p>}
            {concepto==='REMUNERACION' ? <Choferes filas={filas}/> : detalle ? <section className="resumen-panel">
                <h2>{conceptosCosto[concepto]} por {detalle.porChofer ? 'chofer' : 'vehículo'}</h2>
                <TablaInforme columns={especificas} rows={detalle.rows} totals={detalle.totals} />
            </section> : <div className="resumen-tablas-mes consulta-costos-tablas">
                <section className="resumen-panel">
                    <h2>Costos por concepto</h2>
                    <TablaInforme fillHeight={!print} columns={columnasConcepto} {...conceptos} />
                </section>
                <Choferes filas={filas}/>
                <section className="resumen-panel consulta-costos-vehiculos">
                    <h2>Costos directos por vehículo</h2>
                    <TablaInforme columns={columnasVehiculo} {...vehiculos} />
                </section>
            </div>}
            {total.diferenciaParcial && <p>* La diferencia solo incluye importes con estimación y registro comparables.</p>}
            <ConciliacionCostos meses={meses} soloSueldos={concepto==='REMUNERACION'}/>
        </>
    );
}

function Resumen({ params, options, data, loading, error }) {
    if (loading) return <IndicadorCarga etiqueta="Cargando…" />;
    if (error) return <p role="alert">{error}</p>;
    const meses = data.filter(x=>x.concepto==='MES');
    const filas = data.filter(x=>x.concepto!=='MES');
    const operativos = filas.filter(x=>x.concepto!=='REMUNERACION');
    const resumen = consolidarCostos(operativos);
    const detalle = params.concepto && desglosarConcepto(operativos,params.concepto);
    const seleccionado = name => options?.[name]?.find(r => String(r.value) === String(params[name]))?.label ?? params[name];
    const criterios = [
        params.id_vehiculo && ('Vehículo: ' + seleccionado('id_vehiculo')),
        params.id_chofer && ('Chofer: ' + seleccionado('id_chofer')),
        params.concepto && conceptosCosto[params.concepto]
    ].filter(Boolean).join(' · ') || 'General';
    const periodo = mostrarPeriodoMensual(params.fecha_desde, params.fecha_hasta);
    return (
        <InformeConsulta title={title} periodo={periodo} criterios={criterios} className="consulta-costos-seis">
            {print => <Resultados filas={filas} meses={meses} params={params} resumen={resumen} detalle={detalle} concepto={params.concepto} print={print} />}
        </InformeConsulta>
    );
}

const definition = {
    page: { title, subtitle },
    rowKey: 'clave',
    fields: [],
    columns: [],
    filters: [],
    actions: [],
    showList: false,
    permissionResource: 'gastos',
    Summary: Resumen,
    api: {
        buscar: async (params, signal) => {
            const { fecha_desde, fecha_hasta, ...filtros } = params;
            const rows = await requestJson(consultaUrl('/api/informes/costos-operativos', {
                ...filtros, vista:'analisis', desde: fecha_desde, hasta: fecha_hasta
            }), { signal });
            if (!Array.isArray(rows)) throw new Error('El servidor no devolvió un listado válido.');
            return rows;
        },
        opciones: signal => cargarOpciones({
            id_vehiculo: ['/api/vehiculos', 'id_vehiculo', 'placa'],
            id_chofer: ['/api/choferes', 'id_chofer', 'nombre']
        }, signal)
    }
};

export function ConsultaCostosOperativosPage() {
    return <ConsultaCatalogo definition={definition} fields={fields} />;
}
