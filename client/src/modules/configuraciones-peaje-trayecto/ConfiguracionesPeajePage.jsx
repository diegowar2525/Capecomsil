import { columnasVigencia, configurarVigencias } from '../../domain/vigencias.js';
import { ConsultaCatalogo } from '../../components/CatalogoConectado/ConsultaCatalogo.jsx';
import { InformeConsulta } from '../../components/InformeConsulta/InformeConsulta.jsx';
import { TablaInforme } from '../../components/InformeImpresion/InformeImpresion.jsx';
import { mostrarPeriodoMensual } from '../../domain/fechas.js';
import { filtrarOrdenarCatalogo, opcionesFiltro } from '../../domain/catalogoFiltros.js';
import { requestJson } from '../../services/http.js';
import { filters } from './configuraciones-peaje-trayecto.filters.js';

const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
const importe = row => moneda.format(Number(row.importe));
const api = {
    listar: signal => requestJson('/api/configuraciones-peaje-trayecto/historial', { signal }),
    consultar: async (clave, signal) => (await api.listar(signal)).find(row => row.clave === clave),
    opciones: async signal => ({
        id_trayecto: opcionesFiltro(filtrosConsulta.find(filter => filter.name === 'id_trayecto'), await api.listar(signal))
    }),
    buscar: async (values, signal) => filtrarOrdenarCatalogo(await api.listar(signal), {
        filters: filtrosConsulta,
        values,
        compare: () => 0
    })
};

const definition = configurarVigencias({
    page: {
        title: 'Historial de peajes y viáticos',
        subtitle: 'Consulta las vigencias. Cambia los importes desde Trayectos, peajes y viáticos.'
    },
    filters: [
        { name: 'concepto', label: 'Tipo de costo', type: 'select',
            options: ['Peaje', 'Viático por viaje', 'Viático diario'].map(value => ({ value, label: value })) },
        ...filters
    ],
    columns: columnasVigencia([
        { key: 'concepto', label: 'Tipo de costo', table: true },
        { key: 'nombre_trayecto', label: 'Trayecto', table: true, render: row => row.nombre_trayecto ?? 'General' },
        { key: 'importe', label: 'Importe', table: true, numeric: true, render: importe, renderDetail: importe },
        { key: 'observacion', label: 'Observación', table: false }
    ]),
    fields: [],
    actions: [{ id: 'detail', label: 'Ver detalle', readOnly: true }],
    orderOptions: { label: 'inicio de vigencia', compare: (a, b) => a.vigente_desde.localeCompare(b.vigente_desde) },
    api,
    rowKey: 'clave',
    permissionResource: 'configuraciones'
});

const filtrosConsulta = definition.filters;
const camposConsulta = filtrosConsulta.map(({ name, label, type, options }) => ({
    name, label, type, options,
    ...(['fecha_desde', 'fecha_hasta'].includes(name) && { required: true }),
    ...(name === 'id_trayecto' && { source: name }),
    ...(type === 'number' && { numeric: { money: true }, min: 0, step: '0.01' })
}));
const columnasInforme = definition.columns.filter(column => column.table)
    .map(({ key, label, numeric, render }) => ({ key, label, numeric, format: render && ((value, row) => render(row)) }));

function ResumenHistorial({ params, data, loading, error }) {
    if (loading || error) return null;
    return <InformeConsulta title={definition.page.title} periodo={mostrarPeriodoMensual(params.fecha_desde, params.fecha_hasta)}>
        {print => print ? <TablaInforme columns={columnasInforme} rows={data} /> : null}
    </InformeConsulta>;
}

const consulta = { ...definition, filters: [], Summary: ResumenHistorial };

export function ConfiguracionesPeajePage() {
    return <ConsultaCatalogo definition={consulta} fields={camposConsulta} />;
}
