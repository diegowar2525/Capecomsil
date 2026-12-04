import '../../styles/modules/consulta-costos.css';
import { ClipboardList, Calculator, Receipt, CircleAlert } from 'lucide-react';
import { Kpis } from '../resumen/components/ResumenContenido.jsx';
import { mostrarFecha } from '../../domain/fechas.js';
import { ConsultaCatalogo } from '../../components/CatalogoConectado/ConsultaCatalogo.jsx';
import { InformeImpresion, TablaInforme } from '../../components/InformeImpresion/InformeImpresion.jsx';
import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import { dinero } from '../resumen/domain/resumen.js';
import { excesoVisual } from '../../domain/importeVisual.js';
import { consolidarCostos, conceptosCosto, desglosarConcepto } from './domain/costos-consolidados.js';
import { cargarOpciones, consultaUrl } from '../../services/consultas.api.js';
import { requestJson } from '../../services/http.js';
import { useMemo } from 'react';

const title = 'Consulta de costos operativos';
const subtitle = 'Costos consolidados por concepto, vehículo y chofer durante el período seleccionado.';
const fields = [
    { name: 'fecha_desde', label: 'Desde', type: 'date', required: true },
    { name: 'fecha_hasta', label: 'Hasta', type: 'date', required: true },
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
    monto('importe_real', 'Real conocido'),
    { key: 'diferencia', label: 'Diferencia', numeric: true, format: excesoVisual }
];
const columnasVehiculo = [
    { key: 'etiqueta', label: 'Vehículo' },
    ...['COMBUSTIBLE', 'PEAJE', 'MANTENIMIENTO', 'REPARACION'].map(key => monto(key, conceptosCosto[key])),
    monto('total', 'Total conocido')
];
const columnasChofer = [
    { key: 'etiqueta', label: 'Chofer' },
    ...['VIATICO', 'REMUNERACION'].map(key => monto(key, conceptosCosto[key])),
    monto('total', 'Total conocido')
];

function Resultados({ resumen, detalle, concepto, notas, periodo, criterios, print = false }) {
    const { conceptos, vehiculos, choferes } = resumen;
    const total = conceptos.totals;
    const especificas = detalle && [
        { key: 'etiqueta', label: detalle.porChofer ? 'Chofer' : 'Vehículo' },
        { key: 'registros', label: detalle.porChofer ? 'Días registrados' : 'Registros', numeric: true },
        ...columnasConcepto.slice(1),
        ...(concepto === 'VIATICO' || concepto === 'PEAJE' ? [{ key: 'pendientes', label: 'Pendientes de resolver', numeric: true }] : [])
    ];
    return (
        <section className={`consulta-costos-resumen ${print ? 'resumen-periodo-print' : 'resumen-page resumen-panel'}`}>
            {print ? <h2 className="resumen-mes-titulo">{criterios}</h2> :
                <header className="consulta-costos-periodo">
                    <strong>{periodo}</strong><span>{criterios}</span>
                </header>}
            <div className="resumen-mes-contenido">
                <Kpis configuracion={{
                    'Costos consultados': { icon: ClipboardList, color: 'azul' },
                    'Estimado conocido': { icon: Calculator, color: 'violeta' },
                    'Real conocido': { icon: Receipt, color: 'naranja' },
                    'Diferencia': { icon: Calculator, color: total.diferencia == null ? 'violeta' : total.diferencia > 0 ? 'rojo' : total.diferencia < 0 ? 'verde' : 'violeta' },
                    'Sin importe real conocido': { icon: CircleAlert, color: total.importe_real.desconocidos > 0 ? 'naranja' : 'verde' }
                }} items={[
                    ['Costos consultados', total.registros],
                    ['Estimado conocido', formato(total.estimado)],
                    ['Real conocido', formato(total.importe_real)],
                    ['Diferencia', excesoVisual(total.diferencia)],
                    ['Sin importe real conocido', total.importe_real.desconocidos]
                ]} />
                {detalle ? <section className="resumen-panel">
                    <h2>{conceptosCosto[concepto]} por {detalle.porChofer ? 'chofer' : 'vehículo'}</h2>
                    <TablaInforme columns={especificas} rows={detalle.rows} totals={detalle.totals} />
                </section> : <div className="resumen-tablas-mes consulta-costos-tablas">
                    <section className="resumen-panel">
                        <h2>Costos por concepto</h2>
                        <TablaInforme fillHeight={!print} columns={columnasConcepto} {...conceptos} />
                    </section>
                    <section className="resumen-panel">
                        <h2>Costos diarios por chofer</h2>
                        <TablaInforme fillHeight={!print} columns={columnasChofer} {...choferes} />
                    </section>
                    <section className="resumen-panel consulta-costos-vehiculos">
                        <h2>Costos directos por vehículo</h2>
                        <TablaInforme columns={columnasVehiculo} {...vehiculos} />
                    </section>
                </div>}
                <NotasDetalle items={notas} />
            </div>
        </section>
    );
}

function Resumen({ params, options, data, loading, error }) {
    const resumen = useMemo(() => consolidarCostos(data), [data]);
    const detalle = useMemo(() => params.concepto && Object.hasOwn(conceptosCosto, params.concepto)
        ? desglosarConcepto(data, params.concepto) : null, [data, params.concepto]);
    if (loading) return <p role="status">Cargando…</p>;
    if (error) return <p role="alert">{error}</p>;
    const seleccionado = name => options?.[name]?.find(r => String(r.value) === String(params[name]))?.label ?? params[name];
    const criterios = [
        params.id_vehiculo && ('Vehículo: ' + seleccionado('id_vehiculo')),
        params.id_chofer && ('Chofer: ' + seleccionado('id_chofer')),
        params.concepto && conceptosCosto[params.concepto]
    ].filter(Boolean).join(' · ') || 'General';
    const periodo = `Del ${mostrarFecha(params.fecha_desde)} al ${mostrarFecha(params.fecha_hasta)}`;
    const notas = [
        'Los importes corresponden a los costos seleccionados.',
        ...(!detalle ? ['Las tablas por origen desglosan el total por concepto, no constituyen costos adicionales.'] : []),
        ...(params.concepto === 'VIATICO' ? ['Se consideran los viáticos asociados a viajes registrados o con costos conservados, o con resolución vigente. Los pendientes no equivalen a cero.'] : []),
        '— indica un importe desconocido o no estimado. * indica un subtotal parcial de importes conocidos. $0,00 indica ausencia de costos en el grupo o importe conocido igual a cero.',
        'La diferencia se presenta solo si todos los costos del grupo tienen estimado y real.',
        'Combustible y remuneraciones se calculan automáticamente; el importe real no equivale necesariamente a un pago.',
        'Los viáticos y remuneraciones diarios no se atribuyen arbitrariamente a vehículos.',
        ...(params.id_vehiculo ? ['El filtro por vehículo incluye los costos diarios completos de los choferes con viajes asociados; no representa una distribución exclusiva a esa placa.'] : []),
        ...(resumen.otros ? ['Existen conceptos no incluidos en los desgloses por origen; se conservan en el resumen por concepto.'] : [])
    ];
    return (
        <>
            <InformeImpresion
                title={title}
                subtitle={periodo}
                generatedAt={new Date().toLocaleString('sv-SE', { timeZone: 'America/Guayaquil' })}
                orientation="landscape"
                inlineHeading
            >
                <Resultados resumen={resumen} detalle={detalle} concepto={params.concepto} notas={notas} periodo={periodo} criterios={criterios} print />
            </InformeImpresion>
            <Resultados resumen={resumen} detalle={detalle} concepto={params.concepto} notas={notas} periodo={periodo} criterios={criterios} />
        </>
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
                ...filtros, desde: fecha_desde, hasta: fecha_hasta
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
