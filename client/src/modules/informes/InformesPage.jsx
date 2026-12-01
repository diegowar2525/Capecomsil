import { formatearColumnaInforme } from './domain/consulta-formatos.js';
import { filters } from './informes.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './informes.fields.js';
import { columns } from './informes.columns.js';
import { page } from './informes.config.js';
import { actions as declaredActions } from './informes.actions.js';
import { api } from './services/informes.api.js';
import { prepare } from './domain/informes.js';
import { useInformes } from './hooks/useInformes.js';

const actions = declaredActions.map((action) => ({
    ...action,
    tables: action.tables?.map(table => ({ ...table, columns: table.columns.map(formatearColumnaInforme) })),
    query: Boolean(action.readOnly && action.global),
    permission:
        action.id === 'reverse'
            ? 'inventario.revertir'
            : action.id === 'annul'
                ? 'informes.anular'
                : 'informes.consultar'
}));

const definition = {
    showList: false,
    filters,
    fields,
    columns,
    page,
    actions,
    api,
    prepare,
    rowKey: page.rowKey,
    permissionResource: 'informes'
};

export function InformesPage() {
    return <CatalogoConectado definition={definition} controller={useInformes()} />;
}
