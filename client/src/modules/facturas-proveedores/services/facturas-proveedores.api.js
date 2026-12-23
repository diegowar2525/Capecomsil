import { crearCatalogoApi } from '../../../services/catalogo.api.js';
import { requestJson } from '../../../services/http.js';
import { cargarOpciones } from '../../../services/consultas.api.js';
import { api as pagos } from '../../pagos-proveedores/services/pagos-proveedores.api.js';
const path = '/api/facturas-proveedor';
export const api = {
    ...crearCatalogoApi(path),
    periodo: 'fecha',
    opciones: (signal) => cargarOpciones({id_categoria_compra:[path + "/categorias","id_categoria_compra","nombre"],"id_proveedor": ["/api/proveedores", "id_proveedor", "nombre"], "id_producto": ["/api/productos", "id_producto", "nombre"]}, signal),
    ejecutar: (action, id, data) => {
        if (action === 'pay') return pagos.crear({ ...data, id_factura_proveedor: id });
        const route = { annul: 'anular', finish: 'finalizar', fulfill: 'cumplimientos', 'ajuste-cierre': 'ajuste-cierre' }[action];
        if (!route) throw new Error('Acción no admitida.');
        return requestJson(`${path}/${id}/${route}`, { method: 'POST', data });
    }
};
api.relacionados = async (action, id, signal) => {
    const relation = { payments: ['pagos', 'pagos'], receipts: ['recepciones', 'recepciones'], pending: ['pendientes-recepcion', 'pendientes'] }[action];
    return relation ? { [relation[1]]: await requestJson(`${path}/${id}/${relation[0]}`, { signal }) } : null;
};
const opcionesBase = api.opciones;
api.opciones = (signal, action) => ['create', 'edit'].includes(action) ? opcionesBase(signal) : {};
