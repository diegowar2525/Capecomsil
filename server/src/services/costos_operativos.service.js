
const pool = require('../config/database');
const model = require('../models/costos_operativos.model');
const { lock } = require('../utils/transaction.lock');
const { validateId, validateDate, validateDecimal, validateOptionalText } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');
const { createFacturaEnTransaccion } = require('./facturas_proveedor.service');
const pagoModel = require('../models/pago_proveedor.model');
const pagoValidator = require('../utils/validators/pago_proveedor.validators');
const gastoModel = require('../models/gasto.model');

const filtros = (q = {}) => {
  const desde = validateDate(q.desde), hasta = validateDate(q.hasta);
  if (desde > hasta) throw createHttpError('Rango de fechas inválido', 400);
  const situacion = q.situacion || null, concepto = q.concepto || null;
  if (situacion && !['PENDIENTE_RESOLVER', 'PENDIENTE_PAGO', 'PAGADO', 'SIN_COSTO', 'AUTOMATICO', 'CALCULADO'].includes(situacion)) throw createHttpError('Situación inválida', 400);
  if (concepto && !['PEAJE', 'VIATICO', 'MANTENIMIENTO', 'REPARACION', 'REMUNERACION', 'COMBUSTIBLE'].includes(concepto)) throw createHttpError('Concepto inválido', 400);
  return { desde, hasta, situacion, concepto, id_vehiculo: q.id_vehiculo ? validateId(q.id_vehiculo) : null, id_chofer: q.id_chofer ? validateId(q.id_chofer) : null };
};
const listar = async q => {
  const f = filtros(q);
  return {
    rows: await model.listar(f), pendientes_anteriores: await model.anteriores(f.desde),
    combustible: await model.combustible(f)
  };
};
const facturaYPago = async (client, data, lineas) => {
  if (typeof data.pagado !== 'boolean') throw createHttpError('Indique si la factura está pagada', 400);
  const factura = await createFacturaEnTransaccion(client, {
    id_proveedor: data.id_proveedor, numero_factura: data.numero_factura, fecha_emision: data.fecha,
    fecha_vencimiento: data.fecha_vencimiento || null,
    detalles: lineas.map(l => ({
      tipo_concepto: 'SERVICIO', descripcion: l.descripcion, cantidad: 1,
      precio_unitario: l.importe, descuento: 0, porcentaje_impuesto: 0
    }))
  });
  await client.query('UPDATE factura_proveedor SET importe_final_sin_desglose=true WHERE id_factura_proveedor=$1', [factura.id_factura_proveedor]);
  // Los importes capturados son finales; no inventamos un desglose tributario.
  if (data.pagado) {
    const pago = pagoValidator.validateData({
      id_factura_proveedor: factura.id_factura_proveedor,
      fecha_pago: data.fecha_pago || data.fecha, monto: factura.total, forma_pago: data.forma_pago,
      numero_cheque: data.numero_cheque || null, numero_comprobante: data.comprobante_pago || null,
      observacion: 'Pago registrado al resolver el costo'
    });
    if (pago.fecha_pago < data.fecha) throw createHttpError('El pago no puede ser anterior a la factura', 400);
    if (!await pagoModel.create(client, pago)) throw createHttpError('No se pudo registrar el pago', 409);
  }
  return factura;
};
const resolver = async (data, usuario) => {
  if (!data || !Array.isArray(data.costos) || !data.costos.length || data.costos.length > 100) throw createHttpError('Seleccione de 1 a 100 costos', 400);
  if (!['FACTURA', 'SIN_COSTO'].includes(data.resolucion)) throw createHttpError('Resolución inválida', 400);
  const claves = data.costos.map(c => c?.clave);
  if (claves.some(k => typeof k !== 'string' || !/^(VIATICO|PEAJE):[1-9][0-9]*$/.test(k)) || new Set(claves).size !== claves.length) throw createHttpError('Costos inválidos o repetidos', 400);
  const motivo = validateOptionalText(data.motivo, 'motivo', 500);
  if (data.resolucion === 'SIN_COSTO' && !motivo) throw createHttpError('Indique por qué no hubo desembolso', 400);
  const client = await pool.connect();
  try {
    await client.query('BEGIN'); await lock(client);
    const costos = [];
    for (const item of data.costos) {
      const costo = await model.buscar(item.clave, client);
      if (!costo || costo.situacion !== 'PENDIENTE_RESOLVER') throw createHttpError('El costo ya está resuelto o su origen no está vigente. Actualiza el listado.', 409);
      const importe = data.resolucion === 'SIN_COSTO' ? '0' : validateDecimal(item.importe, 'importe real', 10, 2);
      if (data.resolucion === 'FACTURA' && Number(importe) <= 0) throw createHttpError('El importe real debe ser positivo; use Sin costo para cero', 400);
      costos.push({ ...costo, importe });
    }
    let factura;
    if (data.resolucion === 'FACTURA') {
      validateDate(data.fecha);
      factura = await facturaYPago(client, data, costos.map(c => ({ descripcion: c.concepto + ' · ' + c.clave + ' · ' + c.fecha, importe: c.importe })));
    }
    for (const c of costos) {
      let gasto;
      if (factura) {
        gasto = await gastoModel.create(client, {
          id_viaje: c.id_viaje, id_viatico_chofer: c.id_viatico_chofer,
          id_vehiculo: c.id_vehiculo, id_proveedor: factura.id_proveedor, fecha: data.fecha,
          origen: c.concepto,
          monto: c.importe, descripcion: 'Costo real ' + c.clave, numero_comprobante: data.numero_factura
        });
      }
      await client.query(`INSERT INTO costo_resolucion(id_viaje,id_viatico_chofer,id_factura_proveedor,id_gasto,
   estimado,importe_real,motivo,id_usuario) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [c.id_viaje, c.id_viatico_chofer, factura?.id_factura_proveedor, gasto?.id_gasto, c.estimado, c.importe, motivo, usuario]);
    }
    await client.query('COMMIT');
    return { message: 'Costos resueltos', id_factura_proveedor: factura?.id_factura_proveedor ?? null };
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
};
const consultar = async clave => {
  const costo = await model.buscar(clave);
  if (!costo) throw createHttpError('Costo no encontrado', 404);
  costo.historial = (await pool.query(`SELECT r.fecha_creacion,r.importe_real,r.motivo,r.estado,
  r.fecha_reapertura,r.motivo_reapertura,u.nombre usuario_reapertura
  FROM costo_resolucion r LEFT JOIN usuario u ON u.id_usuario=r.id_usuario_reapertura
  WHERE ($1::integer IS NOT NULL AND r.id_viaje=$1 AND $3='PEAJE')
   OR ($2::integer IS NOT NULL AND r.id_viatico_chofer=$2)
  ORDER BY r.id_resolucion DESC`, [costo.id_viaje, costo.id_viatico_chofer, costo.concepto])).rows;
  return costo;
};
const reabrir = async (clave, data, usuario) => {
  const motivo = validateOptionalText(data?.motivo, 'Motivo', 500);
  if (!motivo) throw createHttpError('Indique el motivo de la corrección', 400);
  const client = await pool.connect();
  try {
    await client.query('BEGIN'); await lock(client);
    const costo = await model.buscar(clave, client);
    if (!costo || costo.situacion !== 'SIN_COSTO' || !costo.id_resolucion || costo.factura)
      throw createHttpError('Solo puede reabrirse una resolución sin costo; las facturas se corrigen desde su documento', 409);
    await client.query(`UPDATE costo_resolucion SET estado='ANULADA',motivo_reapertura=$2,
   fecha_reapertura=clock_timestamp(),id_usuario_reapertura=$3 WHERE id_resolucion=$1`, [costo.id_resolucion, motivo, usuario]);
    await client.query('COMMIT'); return { ok: true };
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
};
module.exports = { listar, resolver, filtros, facturaYPago, consultar, reabrir };
