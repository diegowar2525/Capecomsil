import { mostrarInstante } from '../../domain/vigencias.js';
import { fields as modalidadFields } from '../modalidades-tarifa/modalidades-tarifa.fields.js';
import { vigenciasApi } from '../modalidades-tarifa/services/modalidades-tarifa.api.js';
import { conEditorVigencias } from '../../components/VigenciasHistoricas/conEditorVigencias.jsx';
import { comparacionViajes } from '../../components/VigenciasHistoricas/comparacionViajes.js';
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

const definicionBase = {
    renderForm: (props) => <UbicacionForm {...props} fields={fields} />,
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

const nombresModalidad = Object.fromEntries(modalidadFields.find(field => field.name === 'modalidad').options
    .map(({ value, label }) => [value, label]));
const formatoModalidad = fila => nombresModalidad[fila.modalidad ?? fila.importe] ?? 'Sin vigencia';
const definition = conEditorVigencias(definicionBase, {
    api: vigenciasApi,
    titulo: 'Vigencias de modalidad de tarifa',
    rotulo: fila => fila.nombre,
    campos: [modalidadFields.find(field => field.name === 'modalidad')],
    recursoVigencias: 'tarifas',
    configurarCatalogoVigencias: false,
    comparacion: {
        ...comparacionViajes,
        pendiente: 'Modalidad para un viaje nuevo',
        historial: 'Historial de modalidades',
        etiquetaValor: 'Modalidad a la hora consultada',
        valorNumerico: false,
        formatoValor: formatoModalidad,
        nota: 'Los viajes guardados conservan la modalidad y las tarifas aplicadas.',
        vacio: 'La propuesta no cambia la modalidad guardada de los viajes afectados.',
        columnas: [
            { key: 'id_viaje', label: 'Viaje' },
            { key: 'fecha', label: 'Fecha' },
            { key: 'chofer', label: 'Chofer' },
            { key: 'guardado', label: 'Modalidad guardada', render: fila => nombresModalidad[fila.guardado] ?? fila.guardado },
            { key: 'propuesto', label: 'Según propuesta', render: fila => nombresModalidad[fila.propuesto] ?? 'Sin vigencia' }
        ]
    }
});

export function GasolinerasPage() {
    const controller = useGasolineras();
    return <CatalogoConectado definition={definition} controller={controller} />;
}
