import { mostrarInstante } from '../../domain/vigencias.js';
import { ModalidadTarifaForm } from '../modalidades-tarifa/ModalidadTarifaForm.jsx';
import { fields as modalidadFields } from '../modalidades-tarifa/modalidades-tarifa.fields.js';
import { filters } from './gasolineras.filters.js';
import { CatalogoConectado } from '../../components/CatalogoConectado/CatalogoConectado.jsx';
import { fields } from './gasolineras.fields.js';
import { columns } from './gasolineras.columns.js';
import { page } from './gasolineras.config.js';
import { api } from './services/gasolineras.api.js';
import { prepare } from './domain/gasolineras.js';
import { useGasolineras } from './hooks/useGasolineras.js';
import { actions } from './gasolineras.actions.js';

import { UbicacionForm } from '../../components/UbicacionForm/UbicacionForm.jsx';

const definition = {
    renderForm: (props) => <UbicacionForm {...props} fields={fields} />,
    renderActionForm: (props) => props.action.id === 'change-modality' ? <ModalidadTarifaForm {...props} /> : null,
    prepareAction: (action, values, registro) => action.id === 'close-modality'
        ? { idModalidad: registro.id_modalidad_tarifa }
        : values,
    successMessages: { 'close-modality': 'Vigencia cerrada correctamente.' },
    detailColumns: [...columns,
        { key: 'modalidad_actual', label: 'Modalidad actual', options: modalidadFields.find(field => field.name === 'modalidad').options },
        { key: 'modalidad_vigente_desde', label: 'Vigente desde (Ecuador)', renderDetail: row => mostrarInstante(row.modalidad_vigente_desde) }
    ],
    detailFields: fields.filter((field) => !['id_ciudad', 'id_provincia'].includes(field.name)),
    filters,
    fields,
    columns,
    page,
    api,
    prepare,
    rowKey: 'id_gasolinera',
    actions
};

export function GasolinerasPage() {
    const controller = useGasolineras();
    return <CatalogoConectado definition={definition} controller={controller} />;
}
