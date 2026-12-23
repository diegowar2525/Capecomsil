import { listarPaginas } from '../../../services/consultas.api.js';
import { crearCatalogoApi } from '../../../services/catalogo.api.js';
import { requestJson } from '../../../services/http.js';
export const api = {
 ultimaUbicacion: (id_vehiculo, fecha, signal) => requestJson(`/api/viajes/ultima-ubicacion?${new URLSearchParams(fecha ? {id_vehiculo, fecha} : {id_vehiculo})}`, { signal }),
 consultarTarifas: (data, id, signal) => requestJson(`/api/viajes${id ? `/${id}` : ''}/consultar-tarifas`, { method: 'POST', data, signal }),
 estimarCostos: (data, id, signal) => requestJson(`/api/viajes${id ? `/${id}` : ''}/estimar-costos`, { method: 'POST', data, signal }),
 ...crearCatalogoApi('/api/viajes'),
    periodo: 'fecha',
    listar: (signal, filtros = {}) => listarPaginas('/api/viajes', filtros, signal),
 opciones: async (signal, action) => !['create','edit'].includes(action) ? {} : Object.fromEntries(await Promise.all(
  [['terminales','terminales'], ['gasolineras','gasolineras'], ['vehiculos','vehiculos'], ['choferes','choferes'], ['productos','productos-transportados'], ['trayectos','trayectos']].map(async ([key,path]) => [key, await requestJson(`/api/${path}`, { signal })])
 )),
 relacionados: async (action, id, signal) => action === 'history' ? { historial: await requestJson(`/api/viajes/${id}/historial`, { signal }) } : null,
 ejecutar: (action, id, data) => {
  if (action === 'costosAnulacion') return requestJson(`/api/viajes/${id}/costos-anulacion`, { method: 'PUT', data });
  if (action !== 'annul') throw new Error('Acción no admitida.');
  return requestJson(`/api/viajes/${id}/anular`, { method: 'POST', data });
 }
};
