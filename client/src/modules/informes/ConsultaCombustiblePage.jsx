import '../../styles/modules/consulta-costos.css';
import { Calculator, Receipt, Droplets, Gauge, CircleAlert } from 'lucide-react';
import { Kpis } from '../resumen/components/ResumenContenido.jsx';
import { dinero } from '../resumen/domain/resumen.js';
import { ConsultaCatalogo } from '../../components/CatalogoConectado/ConsultaCatalogo.jsx';
import { InformeImpresion, TablaInforme } from '../../components/InformeImpresion/InformeImpresion.jsx';
import { NotasDetalle } from '../../components/NotasDetalle/NotasDetalle.jsx';
import { mostrarFecha } from '../../domain/fechas.js';
import { excesoVisual } from '../../domain/importeVisual.js';
import { consultaUrl } from '../../services/consultas.api.js';
import { requestJson } from '../../services/http.js';
import { crearConsultaInforme } from './services/informes.api.js';
import { consolidarCombustible } from './domain/combustible-consolidado.js';
import { actions } from './informes.actions.js';

const title = 'Consumo de combustible';
const subtitle = 'Consumo medido y comparación económica por vehículo. Períodos de hasta 366 días.';
const api = crearConsultaInforme('consumo-combustible');
const decimal = value => value == null ? '—' : Number(value).toLocaleString('es-EC', { maximumFractionDigits: 6 });
const monto = value => value == null ? '—' : dinero(value);
const estimado = (value, row) => monto(value) + (value != null && row.pendientes_estimacion > 0 ? ' *' : '');
const numeric = (key, label, format = decimal) => ({ key, label, numeric: true, format });
const placa = { key: 'placa', label: 'Vehículo' };
const colsCosto = [placa, numeric('estimado', 'Estimado de viajes', estimado), numeric('adquirido', 'Adquirido', monto),
    numeric('diferencia', 'Adquirido − estimado', excesoVisual), numeric('pendientes_estimacion', 'Sin estimación')];
const colsMedicion = [placa, numeric('intervalos', 'Intervalos medidos'), numeric('sinMedicion', 'Sin medición'),
    numeric('km', 'Km odómetro'), numeric('galones', 'Galones medidos'), numeric('consumo', 'Real (gal/km)'),
    numeric('comparables', 'Comparables'), numeric('consumoComparable', 'Real comparable (gal/km)'), numeric('referencia', 'Referencia (gal/km)')];

function Resumen({ params, options, data, loading, error }) {
    if (loading) return <p role="status">Cargando…</p>;
    if (error) return <p role="alert">{error}</p>;
    const { medicion, costos } = consolidarCombustible(data.filter(r => r.origen === 'medicion'), data.filter(r => r.origen === 'costos'));
    const m = medicion.totals, c = costos.totals;
    const periodo = `Del ${mostrarFecha(params.fecha_desde)} al ${mostrarFecha(params.fecha_hasta)}`;
    const criterios = params.id_vehiculo ? 'Vehículo: ' + (options?.id_vehiculo?.find(r => String(r.value) === String(params.id_vehiculo))?.label ?? params.id_vehiculo) : 'Todos los vehículos';
    const contenido = print => <section className={`consulta-costos-resumen ${print ? 'resumen-periodo-print' : 'resumen-page resumen-panel'}`}>
        {print ? <h2 className="resumen-mes-titulo">{criterios}</h2> : <header className="consulta-costos-periodo"><strong>{periodo}</strong><span>{criterios}</span></header>}
        <div className="resumen-mes-contenido">
            <Kpis configuracion={{
                'Estimado de viajes': { icon: Calculator, color: 'violeta' },
                'Combustible adquirido': { icon: Receipt, color: 'naranja' },
                'Sin estimación': { icon: CircleAlert, color: c.pendientes_estimacion ? 'naranja' : 'verde' },
                'Galones medidos': { icon: Droplets, color: 'amarillo' },
                'Consumo medido (gal/km)': { icon: Gauge, color: 'azul' }
            }} items={[
                ['Estimado de viajes', estimado(c.estimado, c)], ['Combustible adquirido', monto(c.adquirido)],
                ['Sin estimación', c.pendientes_estimacion], ['Galones medidos', m.intervalos ? decimal(m.galones) : '—'],
                ['Consumo medido (gal/km)', decimal(m.consumo)]
            ]} />
            <section className="resumen-panel">
                <h2>Combustible estimado vs. adquirido por vehículo</h2>
                <TablaInforme columns={colsCosto} {...costos} />
            </section>
            <NotasDetalle items={[
                'Compras según fecha de adquisición y estimado según fecha del viaje, incluidos viajes anulados con costos conservados.',
                'La diferencia puede incluir combustible remanente o comprado en otro período; no mide por sí sola exceso de consumo.',
                '— indica importe desconocido; * indica subtotal parcial. No se calcula diferencia cuando faltan estimaciones.'
            ]} />
            <section className="resumen-panel">
                <h2>Consumo medido entre cargas de tanque lleno</h2>
                <TablaInforme columns={colsMedicion} {...medicion} empty="No hay intervalos de tanque lleno para el período." />
            </section>
            <NotasDetalle items={[
                'Se incluyen intervalos cuyo cierre está en el período, incluso si comenzaron antes. Sin carga inicial o sin avance de odómetro no hay medición válida.',
                'Las tasas son ponderadas por kilómetros, no promedios de tasas individuales.',
                'Real comparable y referencia usan únicamente intervalos comparables con estimaciones de viajes suficientes y sin viajes en fechas límite ambiguas.'
            ]} />
        </div>
    </section>;
    return <>
        <InformeImpresion title={title} subtitle={periodo} orientation="landscape" inlineHeading generatedAt={new Date().toLocaleString('sv-SE', { timeZone: 'America/Guayaquil' })}>
            {contenido(true)}
        </InformeImpresion>
        {contenido(false)}
    </>;
}
const fields = actions.find(r => r.id === 'consumo-combustible').fields;
const definition = {
    page: { title, subtitle }, rowKey: 'clave', fields: [], columns: [], filters: [], actions: [],
    showList: false, permissionResource: 'informes', Summary: Resumen,
    api: {
        ...api,
        buscar: async (params, signal) => {
            const [intervalos, costos] = await Promise.all([
                api.buscar(params, signal), requestJson(consultaUrl('/api/informes/combustible-costos', params), { signal })
            ]);
            if (!Array.isArray(costos)) throw new Error('El servidor no devolvió los costos de combustible.');
            return [...intervalos.map(r => ({ ...r, origen: 'medicion', clave: 'M:' + r.id_abastecimiento_fin })),
                ...costos.map(r => ({ ...r, origen: 'costos', clave: 'C:' + r.id_vehiculo }))];
        }
    }
};
export function ConsultaCombustiblePage() {
    return <ConsultaCatalogo definition={definition} fields={fields} />;
}
