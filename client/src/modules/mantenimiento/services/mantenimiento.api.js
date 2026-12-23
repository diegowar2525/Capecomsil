import { crearCatalogoApi } from '../../../services/catalogo.api.js';
import { requestJson } from '../../../services/http.js';
import { cargarOpciones } from '../../../services/consultas.api.js';
const path = '/api/mantenimientos';
export const tiposTrabajoPath = '/api/tipos-trabajo-mantenimiento';
export const tiposTrabajoApi = crearCatalogoApi(tiposTrabajoPath);
export const api = {
    ...crearCatalogoApi(path),
    periodo: 'fecha',
    relacionados: async (action, id, signal) => action === 'history' ? { historial: await requestJson(`${path}/${id}/historial`, { signal }) } : null,
    opciones: (signal, action) => cargarOpciones({ id_factura_proveedor: ["/api/facturas-proveedor", "id_factura_proveedor", row => `${row.numero_factura} · ${row.nombre_proveedor} · ${row.total}`], "id_vehiculo": ["/api/vehiculos", "id_vehiculo", "placa"], "id_proveedor": ["/api/proveedores", "id_proveedor", "nombre"], "id_producto": ["/api/productos", "id_producto", "nombre"], "planes_cumplidos": ["/api/planes-mantenimiento", "id_plan_mantenimiento_vehiculo", row => `${row.nombre} · ${row.placa} · cada ${row.intervalo_km} km`],
        ...(['create','edit'].includes(action) ? { id_tipo_trabajo_mantenimiento: [tiposTrabajoPath, 'id_tipo_trabajo_mantenimiento', 'nombre'] } : {})
    }, signal),
    ejecutar: (action, id, data) => {
        if (action === 'annulPayment') return requestJson(`${path}/${id}/pagos/${data.id_pago_mantenimiento}/anular`, {method:'POST',data:{motivo:data.motivo}});
        const route = { pay: 'pagos', annul: 'anular', fulfill: 'cumplimientos' }[action];
        if (!route) throw new Error('Acción no admitida.');
        return requestJson(`${path}/${id}/${route}`, { method: 'POST', data });
    }
};
