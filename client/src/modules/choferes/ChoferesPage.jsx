import { filters } from './choferes.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './choferes.fields.js';
import { columns } from './choferes.columns.js';
import { page } from './choferes.config.js';
import { api } from './services/choferes.api.js';
import { prepare } from './domain/choferes.js';
import { useChoferes } from './hooks/useChoferes.js';
import { fotoChoferApi } from '../../services/fotos.api.js';

const definition = {
    formMessage:
        'Indica el último día trabajado para cerrar un período. Cuando el chofer regrese, agrega otro período en su misma ficha. La remuneración automática aplica dentro de esas fechas.',
    filters,
    fields,
    formFields: (values, _catalogos, registro) => fields.map(field => field.type === 'rows' ? {
        ...field,
        persistedCount: registro?.periodos_adicionales?.length ?? 0,
        immutableFields: ['fecha_inicio'],
        disableAdd: !(values.periodos_adicionales?.at(-1)?.fecha_fin ??
            (values.periodos_adicionales?.length ? '' : values.fecha_fin_trabajo))
    } : field),
    columns,
    page,
    api,
    prepare,
    rowKey: 'id_chofer',
    foto: fotoChoferApi,
    fotoVariant: 'rostro'
};

export function ChoferesPage() {
    const controller = useChoferes();
    return <CatalogoConectado definition={definition} controller={controller} />;
}
