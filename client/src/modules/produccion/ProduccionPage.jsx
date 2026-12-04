import { ConsultaCatalogo } from '../../components/CatalogoConectado/ConsultaCatalogo.jsx';
import { fields } from './produccion.fields.js';
import { columns } from './produccion.columns.js';
import { api } from './services/produccion.api.js';
import { totales } from './domain/produccion.js';
import { ProduccionResumen } from './components/ProduccionResumen.jsx';
const definition = {
    page: {
        title: 'Producción de viajes',
        subtitle: 'Producción, ingresos y costos estimados por vehículo y terminal. Períodos de hasta 366 días.'
    },
    rowKey: 'id_vehiculo',
    fields: [],
    columns,
    actions: [],
    filters: [],
    showClearFilters: false,
    permissionResource: 'informes',
    api,
    showList: false,
    totals: totales,
    Summary: ProduccionResumen
};
export function ProduccionPage() {
    return <ConsultaCatalogo definition={definition} fields={fields} />;
}
