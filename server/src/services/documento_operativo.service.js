const { createFacturaEnTransaccion } = require('./facturas_proveedor.service');
const pagoModel = require('../models/pago_proveedor.model');
const pagoValidator = require('../utils/validators/pago_proveedor.validators');
const { createHttpError } = require('../utils/errors/http.error');
const facturaYPago = async (client, data, lineas) => {
  if (typeof data.pagado !== 'boolean') throw createHttpError('Indique si la factura está pagada', 400);
  if ((await client.query("SELECT FROM proveedor WHERE id_proveedor=$1 AND upper(btrim(nombre))='MECHITA'", [data.id_proveedor])).rowCount)
    throw createHttpError('Para Mechita seleccione Recibo de Mechita y facture el consumo al cierre del mes', 400);
  const factura = await createFacturaEnTransaccion(client, {
    id_proveedor: data.id_proveedor, numero_factura: data.numero_factura, fecha_emision: data.fecha,
    fecha_vencimiento: data.fecha_vencimiento,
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
module.exports = { facturaYPago };
