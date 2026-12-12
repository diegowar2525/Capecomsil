import { crudActions } from '../../components/CatalogoConectado/catalogo.actions.js';
import { fields } from '../modalidades-tarifa/modalidades-tarifa.fields.js';
import { columns } from '../modalidades-tarifa/modalidades-tarifa.columns.js';

export const actions = [
    ...crudActions,
    {
        id: 'modalities',
        permission: 'tarifas.consultar',
        parent: 'detail',
        label: 'Historial de modalidades',
        readOnly: true,
        tables: [{ name: 'modalidades', label: 'Vigencias', columns, rowKey: 'id_modalidad_tarifa' }]
    },
    {
        id: 'change-modality',
        vigencias: true,
        permission: 'tarifas.editar',
        parent: 'edit',
        label: 'Cambiar modalidad',
        fields: fields.filter((field) => field.name !== 'id_gasolinera'),

    },
    {
        id: 'close-modality',
        vigencias: true,
        permission: 'tarifas.editar',
        parent: 'edit',
        label: 'Cerrar vigencia',
        available: row => Boolean(row?.id_modalidad_tarifa),
        message: 'La modalidad quedará en el historial. La gasolinera necesitará una nueva modalidad vigente para registrar entregas.'
    }
];
