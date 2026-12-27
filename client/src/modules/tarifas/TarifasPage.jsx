import { conEditorVigencias } from '../../components/VigenciasHistoricas/conEditorVigencias.jsx';
import { comparacionViajes } from '../../components/VigenciasHistoricas/comparacionViajes.js';
import { dineroTasa } from '../../domain/dinero.js';
import { filters } from './tarifas.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './tarifas.fields.js';
import { columns } from './tarifas.columns.js';
import { page } from './tarifas.config.js';
import { actions as declaredActions } from './tarifas.actions.js';
import { api, vigenciasApi } from './services/tarifas.api.js';
import { prepare } from './domain/tarifas.js';
import { useTarifas } from './hooks/useTarifas.js';
const permissions = {
    annul: 'tarifas.anular',
    finish: 'mantenimientos.finalizar',
    fulfill: 'mantenimientos.registrar_cumplimientos',
    payments: 'pagos_proveedor.consultar',
    receipts: 'recepciones.consultar',
    pending: 'recepciones.consultar',
    receive: 'recepciones.crear'
};
const actions = declaredActions.map((action) => ({
    ...action,
    permission: permissions[action.id] ?? action.permission
}));
const definition = conEditorVigencias({
    filters,
    fields,
    columns,
    page,
    actions,
    api,
    prepare,
    rowKey: page.rowKey,
    permissionResource: 'tarifas'
}, {
    api: vigenciasApi,
    titulo: 'Vigencias de tarifa por gasolinera y terminal',
    campos: fields.filter(campo => campo.name === 'valor_por_galon'),
    rotulo: fila => `${fila.nombre_gasolinera} · ${fila.nombre_terminal}`,
    comparacion: { ...comparacionViajes, historial: 'Vigencias de la tarifa', etiquetaValor: 'Valor por galón',
        formatoValor: fila => dineroTasa(fila.importe) }
});
export function TarifasPage({ integrado = false }) {
    return <CatalogoConectado definition={definition} controller={useTarifas()} headerLevel={integrado ? 'h2' : 'h1'} />;
}
