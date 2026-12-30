import { requestJson } from '../../../services/http.js';
import { cargarAsignacionChofer } from '../../../services/asignacion-chofer.api.js';
export const consultarCostos = (consulta, signal) =>
    requestJson('/api/costos-operativos?' + new URLSearchParams(consulta), {
        signal
    });
export const consultarCosto = (id, signal) =>
    requestJson('/api/costos-operativos/' + encodeURIComponent(id), { signal });
export const consultarFacturasRendicion = signal => requestJson('/api/costos-operativos/facturas-rendicion', { signal });
export const ejecutarCosto = (action, id, data) =>
    requestJson(
        action === 'reabrir'
            ? '/api/costos-operativos/' + encodeURIComponent(id) + '/reabrir'
            : action === 'corregir'
                ? '/api/costos-operativos/' + encodeURIComponent(id) + '/corregir-recibo'
                : action === 'agrupar'
                    ? '/api/costos-operativos/agrupar-recibo'
                    : '/api/costos-operativos/resolver',
        { method: 'POST', data }
    );
export async function cargarCatalogosCostos(signal) {
    const [asignacion, proveedores] = await Promise.all([
        cargarAsignacionChofer(signal),
        requestJson('/api/proveedores', { signal })
    ]);
    return { ...asignacion, proveedores };
}
