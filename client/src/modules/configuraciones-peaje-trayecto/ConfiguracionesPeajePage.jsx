import { columnasVigencia, configurarVigencias } from '../../domain/vigencias.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { useCatalogo } from '../../hooks/useCatalogo.js';
import { requestJson } from '../../services/http.js';
import { filters } from './configuraciones-peaje-trayecto.filters.js';

const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
const importe = row => moneda.format(Number(row.importe));
const api = {
    listar: signal => requestJson('/api/configuraciones-peaje-trayecto/historial', { signal }),
    consultar: async (clave, signal) => (await api.listar(signal)).find(row => row.clave === clave)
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
    api,
    rowKey: 'clave',
    permissionResource: 'configuraciones'
});

export function ConfiguracionesPeajePage() {
    return <CatalogoConectado definition={definition} controller={useCatalogo(api, definition.rowKey)} />;
}
