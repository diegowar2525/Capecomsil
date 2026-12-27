import { filters } from './choferes.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { camposFicha, fields } from './choferes.fields.js';
import { columns } from './choferes.columns.js';
import { page } from './choferes.config.js';
import { api } from './services/choferes.api.js';
import { prepare } from './domain/choferes.js';
import { useChoferes } from './hooks/useChoferes.js';
import { fotoChoferApi } from '../../services/fotos.api.js';
import { crudActions } from '../../components/CatalogoConectado/catalogo.actions.js';
import { PeriodosTrabajoChofer } from './components/PeriodosTrabajoChofer.jsx';

const periodosAction = { id: 'periodos', label: 'Períodos de trabajo', icon: 'calendar',
    placement: 'row', withoutModal: true, permission: 'catalogos.consultar' };

const definition = {
    formMessage: 'Usa «Períodos de trabajo» para consultar o actualizar las fechas de ingreso y reingreso de un chofer.',
    filters,
    fields,
    formFields: (_values, _catalogos, registro) => registro ? camposFicha : fields,
    columns,
    page,
    api,
    prepare,
    rowKey: 'id_chofer',
    foto: fotoChoferApi,
    fotoVariant: 'rostro',
    actions: [...crudActions, periodosAction],
    detailActions: (_registro, permisos) => permisos.includes(periodosAction.permission) ? [periodosAction] : [],
    renderDirectAction: ({ registro, onClose, onBack, onSaved }) => <PeriodosTrabajoChofer registro={registro}
        onClose={onClose} onBack={onBack} onSaved={resultado => onSaved('periodos', resultado)} />,
    successMessages: { periodos: 'Períodos de trabajo actualizados.' }
};

export function ChoferesPage() {
    const controller = useChoferes();
    return <CatalogoConectado definition={definition} controller={controller} />;
}
