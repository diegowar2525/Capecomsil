const { facturaYPago } = require('./documento_operativo.service');

const pool = require('../config/database');
const model = require('../models/costos_operativos.model');
const { facturasParaRendicion } = require('../models/factura_proveedor.model');
const { lock } = require('../utils/transaction.lock');
const { validateId, validateDate, validateDecimal, validateOptionalText } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');

const filtros = (q = {}) => {
  const desde = validateDate(q.desde), hasta = validateDate(q.hasta);
  if (desde > hasta) throw createHttpError('Rango de fechas inválido', 400);
  const situacion = q.situacion || null, concepto = q.concepto || null;
  if (situacion && !['PENDIENTE_RESOLVER', 'PENDIENTE_PAGO', 'PAGADO', 'RECIBO_MECHITA', 'SIN_COSTO', 'AUTOMATICO', 'CALCULADO', 'PENDIENTE_ESTIMACION'].includes(situacion)) throw createHttpError('Situación inválida', 400);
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
const listarConsulta = async q => {
  if (q.vista !== 'analisis') return model.listar(filtros(q));
  const adicional = ['ANTICIPO','ADICIONAL','EXTRA'].includes(q.concepto);
  const f = filtros(adicional ? {...q,concepto:null} : q);
  if (adicional) f.concepto = q.concepto;
  return require('../models/consulta_costos.model').consultar(f);
};
const resolver = async (data, usuario) => {
  if (!data || !Array.isArray(data.costos) || !data.costos.length || data.costos.length > 10) throw createHttpError('Seleccione de 1 a 10 costos', 400);
  if (!['RECIBO_MECHITA', 'FACTURA', 'FACTURA_EXISTENTE', 'SIN_COSTO'].includes(data.resolucion)) throw createHttpError('Resolución inválida', 400);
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
      if (data.resolucion !== 'SIN_COSTO' && Number(importe) <= 0) throw createHttpError('El importe real debe ser positivo; use Sin costo para cero', 400);
      costos.push({ ...costo, importe });
    }
    let factura, recibo;
    if (data.resolucion === 'RECIBO_MECHITA') {
      recibo = await require('./recibo_mechita.service').registrar(client, data.numero_recibo, data.fecha_recibo, usuario, data);
    }
    if (data.resolucion === 'FACTURA') {
      validateDate(data.fecha);
      factura = await facturaYPago(client, data, costos.map(c => ({ descripcion: c.concepto + ' · ' + c.clave + ' · ' + c.fecha, importe: c.importe })));
    }
    if (data.resolucion === 'FACTURA_EXISTENTE') {
      if (data.pagado) throw createHttpError('La vinculación no registra un pago', 400);
      const id = validateId(data.id_factura_proveedor);
      await client.query('SELECT 1 FROM factura_proveedor WHERE id_factura_proveedor=$1 FOR UPDATE', [id]);
      [factura] = await facturasParaRendicion(id, client);
      if (!factura) throw createHttpError('La factura no está disponible para rendir costos', 409);
      const centavos = valor => Math.round(Number(valor) * 100);
      const aplicado = costos.reduce((total, costo) => total + centavos(costo.importe), 0);
      if (aplicado > centavos(factura.saldo_por_rendir)) throw createHttpError('El importe supera el saldo por rendir de la factura', 409);
    }
    for (const c of costos) {
      await client.query(`INSERT INTO costo_resolucion(id_viaje,id_viatico_chofer,id_factura_proveedor,
   estimado,importe_real,motivo,id_usuario,id_recibo_mechita) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [c.id_viaje, c.id_viatico_chofer, factura?.id_factura_proveedor, c.estimado, c.importe, motivo, usuario, recibo]);
    }
    await client.query('COMMIT');
    return { message: 'Costos resueltos', id_recibo_mechita: recibo, id_factura_proveedor: factura?.id_factura_proveedor ?? null };
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
};
const consultar = async clave => {
  const costo = await model.buscar(clave);
  if (!costo) throw createHttpError('Costo no encontrado', 404);
  costo.historial = (await pool.query(`SELECT r.fecha_creacion,r.importe_real,r.motivo,r.estado,r.fecha_anulacion,r.motivo_anulacion,r.historico,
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
const corregirRecibo = async (clave, data, usuario) => {
  const motivo = validateOptionalText(data?.motivo, 'Motivo de la corrección', 500);
  if (!motivo) throw createHttpError('Indique el motivo de la corrección', 400);
  const importe = validateDecimal(data?.importe_real, 'importe real', 10, 2);
  if (Number(importe) <= 0) throw createHttpError('El importe real debe ser positivo', 400);
  const client = await pool.connect();
  try {
    await client.query('BEGIN'); await lock(client);
    const costo = await model.buscar(clave, client);
    if (!costo || costo.situacion !== 'RECIBO_MECHITA' || !costo.id_resolucion || !costo.id_recibo_mechita || costo.factura)
      throw createHttpError('Solo puede corregirse una resolución vigente vinculada a un recibo de Mechita', 409);
    const { rows: [anterior] } = await client.query(`
      UPDATE costo_resolucion
      SET estado='ANULADA', fecha_anulacion=clock_timestamp() AT TIME ZONE 'America/Guayaquil', motivo_anulacion=$2
      WHERE id_resolucion=$1 AND estado='VIGENTE' AND id_recibo_mechita=$3
      RETURNING id_viaje,id_viatico_chofer,estimado,id_recibo_mechita
    `, [costo.id_resolucion, motivo, costo.id_recibo_mechita]);
    if (!anterior) throw createHttpError('La resolución cambió; actualiza la consulta y vuelve a intentar', 409);
    await client.query(`
      INSERT INTO costo_resolucion(id_viaje,id_viatico_chofer,id_factura_proveedor,
        estimado,importe_real,motivo,id_usuario,id_recibo_mechita)
      VALUES($1,$2,NULL,$3,$4,$5,$6,$7)
    `, [anterior.id_viaje, anterior.id_viatico_chofer, anterior.estimado, importe, motivo,
      usuario ?? null, anterior.id_recibo_mechita]);
    await client.query('COMMIT');
    return { ok: true };
  } catch (e) { await client.query('ROLLBACK'); throw e; }
  finally { client.release(); }
};

const agruparConRecibo = async (data, usuario) => {
  const idRecibo = validateId(data?.id_recibo_mechita);
  const claveReferencia = data?.referencia_clave;
  if (typeof claveReferencia !== 'string' || !/^(VIATICO|PEAJE):[1-9][0-9]*$/.test(claveReferencia))
    throw createHttpError('Seleccione un costo ya vinculado al recibo existente', 400);
  if (!Array.isArray(data?.costos) || !data.costos.length || data.costos.length > 10)
    throw createHttpError('Seleccione de 1 a 10 costos pendientes', 400);
  const claves = data.costos.map(c => c?.clave);
  if (claves.some(k => typeof k !== 'string' || !/^(VIATICO|PEAJE):[1-9][0-9]*$/.test(k)) || new Set(claves).size !== claves.length || claves.includes(claveReferencia))
    throw createHttpError('Costos inválidos o repetidos', 400);
  const motivoIngresado = validateOptionalText(data.motivo, 'motivo', 500);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lock(client);
    const referencia = await model.buscar(claveReferencia, client);
    if (!referencia || referencia.situacion !== 'RECIBO_MECHITA' ||
        Number(referencia.id_recibo_mechita) !== Number(idRecibo) || !referencia.id_resolucion)
      throw createHttpError('El costo de referencia ya no está vinculado a ese recibo. Actualiza el listado.', 409);
    const { rowCount } = await client.query(`
      SELECT 1 FROM costo_resolucion
      WHERE id_resolucion = $1 AND id_recibo_mechita = $2 AND estado = 'VIGENTE'
      FOR UPDATE
    `, [referencia.id_resolucion, idRecibo]);
    if (!rowCount) throw createHttpError('La resolución de referencia cambió. Actualiza el listado.', 409);
    const { rows: [recibo] } = await client.query(
      'SELECT numero, fecha::text FROM recibo_mechita WHERE id_recibo_mechita = $1 FOR UPDATE', [idRecibo]);
    if (!recibo) throw createHttpError('El recibo de Mechita ya no existe', 409);
    const costos = [];
    for (const item of data.costos) {
      const costo = await model.buscar(item.clave, client);
      if (!costo || costo.situacion !== 'PENDIENTE_RESOLVER')
        throw createHttpError('Solo se pueden agregar costos pendientes. Actualiza el listado.', 409);
      if (costo.fecha !== referencia.fecha || Number(costo.id_chofer) !== Number(referencia.id_chofer))
        throw createHttpError('Solo puedes agrupar costos del mismo chofer y fecha que el costo vinculado al recibo', 409);
      const importe = validateDecimal(item.importe, 'importe real', 10, 2);
      if (Number(importe) <= 0) throw createHttpError('El importe real debe ser positivo', 400);
      costos.push({ ...costo, importe });
    }
    const motivo = motivoIngresado || `Agregado al recibo de Mechita ${recibo.numero}`;
    for (const costo of costos) {
      await client.query(`
        INSERT INTO costo_resolucion(id_viaje,id_viatico_chofer,id_factura_proveedor,
          estimado,importe_real,motivo,id_usuario,id_recibo_mechita)
        VALUES($1,$2,NULL,$3,$4,$5,$6,$7)
      `, [costo.id_viaje, costo.id_viatico_chofer, costo.estimado, costo.importe, motivo, usuario, idRecibo]);
    }
    await client.query('COMMIT');
    return { ok: true, id_recibo_mechita: idRecibo, numero_recibo: recibo.numero, costos_agregados: costos.length };
  } catch (e) { await client.query('ROLLBACK'); throw e; }
  finally { client.release(); }
};

module.exports = { listar, listarConsulta, resolver, filtros, facturaYPago, consultar, reabrir, corregirRecibo, agruparConRecibo, facturasParaRendicion };
