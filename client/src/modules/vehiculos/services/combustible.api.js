import { requestJson } from '../../../services/http.js';
export const listarCombustible = (signal) =>
    requestJson('/api/control-combustible', { signal });
export const listarMovimientosCombustible = (id, signal) =>
    requestJson(`/api/control-combustible/${id}/movimientos`, { signal });
export const ajustarCombustible = (id, accion, values) =>
    requestJson(`/api/control-combustible/${id}`, {
        method: 'POST',
        data: { ...values, accion }
    });
