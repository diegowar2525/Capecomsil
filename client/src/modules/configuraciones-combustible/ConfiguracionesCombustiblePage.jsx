import { conEditorVigencias } from '../../components/VigenciasHistoricas/conEditorVigencias.jsx';
import { comparacionViajes } from '../../components/VigenciasHistoricas/comparacionViajes.js';
import { filters } from './configuraciones-combustible.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './configuraciones-combustible.fields.js';
import { columns } from './configuraciones-combustible.columns.js';
import { page } from './configuraciones-combustible.config.js';
import { api, vigenciasApi } from './services/configuraciones-combustible.api.js';
import { prepare } from './domain/configuraciones-combustible.js';
import { useConfiguracionesCombustible } from './hooks/useConfiguracionesCombustible.js';
import { dineroTasa } from '../../domain/dinero.js';

const decimal = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 6 });
const precio = fila => dineroTasa(fila.precio_por_galon);
const consumo = fila => decimal.format(Number(fila.consumo_galones_km));
const definition = conEditorVigencias({
    filters,
    fields,
    columns,
    page,
    api,
    prepare,
    rowKey: page.rowKey,
    permissionResource: 'configuraciones'
}, {
    api: vigenciasApi,
    titulo: 'Vigencias de combustible',
    campos: fields.filter(campo => campo.name !== 'observacion'),
    comparacion: { ...comparacionViajes, historial: 'Vigencias de combustible', etiquetaValor: 'Precio por galón',
        formatoValor: precio,
        adicionales: [{ key: 'consumo_galones_km', label: 'Consumo (galones/km)', numeric: true, render: consumo }] }
});
export function ConfiguracionesCombustiblePage({ integrado = false }) {
    return <CatalogoConectado definition={definition} controller={useConfiguracionesCombustible()}
        headerLevel={integrado ? 'h2' : 'h1'} />;
}
