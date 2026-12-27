import { conEditorVigencias } from '../../components/VigenciasHistoricas/conEditorVigencias.jsx';
import { comparacionViajes } from '../../components/VigenciasHistoricas/comparacionViajes.js';
import { dineroTasa } from '../../domain/dinero.js';
import { filters } from './tarifas-capacidad.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './tarifas-capacidad.fields.js';
import { columns } from './tarifas-capacidad.columns.js';
import { page } from './tarifas-capacidad.config.js';
import { actions as declaredActions } from './tarifas-capacidad.actions.js';
import { api, vigenciasApi } from './services/tarifas-capacidad.api.js';
import { prepare } from './domain/tarifas-capacidad.js';
import { useTarifasCapacidad } from './hooks/useTarifasCapacidad.js';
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
    titulo: 'Vigencias de tarifa por capacidad',
    campos: fields.filter(campo => campo.name === 'valor_por_galon'),
    rotulo: fila => `${fila.nombre_gasolinera} · ${Number(fila.capacidad_galones).toLocaleString('es-EC')} galones`,
    comparacion: { ...comparacionViajes, historial: 'Vigencias de la tarifa', etiquetaValor: 'Valor por galón',
        formatoValor: fila => dineroTasa(fila.importe) }
});
export function TarifasCapacidadPage({ integrado = false }) {
    return <CatalogoConectado definition={definition} controller={useTarifasCapacidad()} headerLevel={integrado ? 'h2' : 'h1'} />;
}
