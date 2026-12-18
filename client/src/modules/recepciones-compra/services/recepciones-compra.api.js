import { requestJson } from '../../../services/http.js';
export const api = {
 buscar: (values, signal) => requestJson(`/api/facturas-proveedor/${values.id_factura_proveedor}/recepciones`, { signal }),
 listar: signal => requestJson('/api/recepciones-compra', { signal }),
 consultar: (id, signal) => requestJson(`/api/recepciones-compra/${id}`, { signal }),
 listarPendientes: signal => requestJson('/api/recepciones-compra/pendientes', { signal }),
 crear: data => requestJson('/api/recepciones-compra', { method: 'POST', data }),
 opciones: async (signal, action) => {
  if (action !== 'create' && action !== 'pending') return {};
  const pendientes = await api.listarPendientes(signal);
  const facturas = new Map();
  const detallesPorFactura = {};
  for (const fila of pendientes) {
   const id = String(fila.id_factura_proveedor);
   facturas.set(id, { value: id, label: `${fila.numero_factura} · ${fila.nombre_proveedor}` });
   (detallesPorFactura[id] ??= []).push({
    value: String(fila.id_detalle_factura_proveedor),
    label: `${fila.descripcion} · Pendiente: ${fila.pendiente_recibir}`
   });
  }
  return { id_factura_proveedor: [...facturas.values()], detallesPorFactura };
 },
 pendientes: (id, signal) => requestJson(`/api/facturas-proveedor/${id}/pendientes-recepcion`, { signal }),
 ejecutar: async (action, id, values) => {
  if (action === 'pending') return { pendientes: await api.pendientes(values.id_factura_proveedor) };
  if (action === 'annul') return requestJson(`/api/recepciones-compra/${id}/anular`, { method: 'POST', data: values });
  throw new Error('Acción no admitida.');
 }
};
