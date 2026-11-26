import { requestJson } from './http.js';
export async function cargarAsignacionChofer(signal) {
    const [vehiculos, choferes] = await Promise.all(
        ['/api/vehiculos', '/api/choferes'].map((path) =>
            requestJson(path, { signal })
        )
    );
    return { vehiculos, choferes };
}
