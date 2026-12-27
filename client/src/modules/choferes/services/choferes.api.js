import { crearCatalogoApi } from '../../../services/catalogo.api.js';
import { requestJson } from '../../../services/http.js';

export const api = {
    ...crearCatalogoApi('/api/choferes')
};

const rutaPeriodos = id => `/api/choferes/${id}/periodos-trabajo`;
export const periodosTrabajoApi = {
    listar: (id, signal) => requestJson(rutaPeriodos(id), { signal }),
    previsualizar: (id, data, signal) => requestJson(`${rutaPeriodos(id)}/vista-previa`, { method: 'POST', data, signal }),
    guardar: (id, data) => requestJson(rutaPeriodos(id), { method: 'POST', data })
};
