import { requestJson } from './http.js';

export function crearVigenciasApi(ruta) {
    return {
        listar: (id, _concepto, signal) => requestJson(ruta(id), { signal }),
        previsualizar: (id, data, signal) => requestJson(`${ruta(id)}/vista-previa`, { method: 'POST', data, signal }),
        guardar: (id, data) => requestJson(ruta(id), { method: 'POST', data })
    };
}
