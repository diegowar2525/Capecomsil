import { PanelInforme } from '../../components/PanelInforme/PanelInforme.jsx';
import { IndicadorCarga } from '../../components/IndicadorCarga/IndicadorCarga.jsx';
import { camposPeriodo } from '../../domain/campos-periodo.js';
import { Calculator, Receipt, Droplets, Gauge, CircleAlert } from 'lucide-react';
import { Kpis } from '../../components/Kpis/Kpis.jsx';
import { dinero } from '../../domain/dinero.js';
import { ConsultaCatalogo } from '../../components/CatalogoConectado/ConsultaCatalogo.jsx';
import { TablaInforme } from '../../components/TablaInforme/TablaInforme.jsx';
import { InformeConsulta } from '../../components/InformeConsulta/InformeConsulta.jsx';
import { mostrarPeriodoMensual } from '../../domain/fechas.js';
import { excesoVisual } from '../../domain/importeVisual.js';
import { consultaUrl } from '../../services/consultas.api.js';
import { requestJson } from '../../services/http.js';
import { crearConsultaInforme } from './services/informes.api.js';
import { consolidarCombustible } from './domain/combustible-consolidado.js';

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
    if (loading) return <IndicadorCarga etiqueta="Cargando…" />;
    if (error) return <p role="alert">{error}</p>;
    const { medicion, costos } = consolidarCombustible(data.filter(r => r.origen === 'medicion'), data.filter(r => r.origen === 'costos'));
    const m = medicion.totals, c = costos.totals;
    const periodo = mostrarPeriodoMensual(params.fecha_desde, params.fecha_hasta);
    const criterios = params.id_vehiculo ? 'Vehículo: ' + (options?.id_vehiculo?.find(r => String(r.value) === String(params.id_vehiculo))?.label ?? params.id_vehiculo) : 'Todos los vehículos';
    return (
        <InformeConsulta title={title} periodo={periodo} criterios={criterios}>
            <Kpis configuracion={{
                'Estimado de viajes': { icon: Calculator, color: 'violeta' },
                'Combustible adquirido': { icon: Receipt, color: 'rojo' },
                'Sin estimación': { icon: CircleAlert, color: c.pendientes_estimacion ? 'naranja' : 'verde' },
                'Galones medidos': { icon: Droplets, color: 'amarillo' },
                'Consumo medido (gal/km)': { icon: Gauge, color: 'azul' }
            }} items={[
                ['Estimado de viajes', estimado(c.estimado, c)], ['Combustible adquirido', monto(c.adquirido)],
                ['Sin estimación', c.pendientes_estimacion], ['Galones medidos', m.intervalos ? decimal(m.galones) : '—'],
                ['Consumo medido (gal/km)', decimal(m.consumo)]
            ]} />
            <PanelInforme title="Combustible estimado vs. adquirido por vehículo">
                <TablaInforme columns={colsCosto} {...costos} />
            </PanelInforme>
            <PanelInforme title="Consumo medido entre cargas de tanque lleno">
                <TablaInforme columns={colsMedicion} {...medicion} empty="No hay intervalos de tanque lleno para el período." />
            </PanelInforme>
        </InformeConsulta>
    );
}
const fields = [
    ...camposPeriodo,
    { name: 'id_vehiculo', label: 'Vehículo', type: 'select', source: 'id_vehiculo' }
];
const definition = {
    initialFilters() {
        const query = new URLSearchParams(window.location.hash.split('?')[1]);
        const values = {};
        if (/^\d{4}-(0[1-9]|1[0-2])$/.test(query.get('hasta'))) values.fecha_hasta=query.get('hasta');
        if (/^[1-9]\d*$/.test(query.get('vehiculo'))) values.id_vehiculo=query.get('vehiculo');
        return values;
    },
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
