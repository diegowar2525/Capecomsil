import { crearCatalogoApi } from '../../../services/catalogo.api.js';
import { requestJson } from '../../../services/http.js';
import { api as modalidadesApi } from '../../modalidades-tarifa/services/modalidades-tarifa.api.js';

import { cargarOpciones } from '../../../services/consultas.api.js';

export const api = {
    opciones: signal => cargarOpciones({id_empresa: ['/api/empresas', 'id_empresa', 'nombre'], id_provincia: ['/api/provincias', 'id_provincia', 'nombre'], id_ciudad: ['/api/ciudades', 'id_ciudad', 'nombre']}, signal),
    ...crearCatalogoApi('/api/gasolineras'),
    relacionados: async (action, id, signal) => action === 'modalities'
        ? { modalidades: await requestJson(`/api/modalidades-tarifa?id_gasolinera=${id}`, { signal }) } : null,
    ejecutar: (action, id, values) => {
        if (action === 'close-modality') {
            return requestJson(`/api/modalidades-tarifa/${values.idModalidad}`, { method: 'DELETE' });
        }
        if (action !== 'change-modality') throw new Error('Acción no admitida.');
        return modalidadesApi.crear({ id_gasolinera: id, modalidad: values.modalidad });
    }
};
