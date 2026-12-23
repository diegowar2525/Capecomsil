const pool = require("../config/database");
const mantenimientoModel = require("../models/mantenimiento.model");
const pagoMantenimientoModel = require("../models/pago_mantenimiento.model");
const { lock } = require("../utils/transaction.lock");
const { validateId } = require("../utils/validators/common.validators");
const { validateData } = require("../utils/validators/pago_mantenimiento.validators");
const { createHttpError } = require("../utils/errors/http.error");

const createPago = async (id, data) => {
    id = validateId(id);
    const datosValidados = validateData(data);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await lock(client);
        const mantenimiento = await mantenimientoModel.findByIdForUpdate(client, id);
        if (!mantenimiento) {
            throw createHttpError("Mantenimiento no encontrado", 404);
        }
        if (mantenimiento.estado !== "REGISTRADO") {
            throw createHttpError("El trabajo está anulado", 409);
        }
        if (mantenimiento.id_recibo_mechita) throw createHttpError('El recibo se paga en la factura mensual de Mechita', 409);
        if (mantenimiento.pago_directo_automatico) {
            throw createHttpError("El pago se administra junto con el mantenimiento; edite el trabajo para corregirlo", 409);
        }
        if (mantenimiento.id_factura_proveedor) {
            throw createHttpError("Registre este pago desde Pagos a proveedores usando la factura vinculada", 409);
        }
        const creado = await pagoMantenimientoModel.create(client, {
            ...datosValidados,
            origen: "MANTENIMIENTO", id_mantenimiento: id, id_vehiculo: mantenimiento.id_vehiculo,
            id_proveedor: mantenimiento.id_proveedor, descripcion: "Pago directo al taller"
        });
        const gasto = creado;
        const resumen = await pagoMantenimientoModel.resumen(id, client);
        await client.query("COMMIT");
        return { ...gasto, ...resumen };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};
const anularPago = async (id, idPago, data) => {
    id = validateId(id); idPago = validateId(idPago);
    const motivo = require('../utils/validators/anulacion.validators').validateMotivo(data);
    const client = await pool.connect();
    try {
        await client.query('BEGIN'); await lock(client);
        const trabajo = await mantenimientoModel.findByIdForUpdate(client, id);
        if (!trabajo) throw createHttpError('Mantenimiento no encontrado', 404);
        if (trabajo.pago_directo_automatico) throw createHttpError('Corrija el pago desde el mantenimiento', 409);
        const pago = (await client.query('SELECT 1 FROM pago_mantenimiento_directo WHERE id_pago_mantenimiento=$1 AND id_mantenimiento=$2', [idPago, id])).rows[0];
        if (!pago) throw createHttpError('Pago directo no encontrado', 404);
        const resultado = await pagoMantenimientoModel.anular(client, idPago, motivo);
        if (!resultado) throw createHttpError('El pago ya está anulado', 409);
        await client.query('COMMIT'); return resultado;
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
};
module.exports = { createPago, anularPago };
