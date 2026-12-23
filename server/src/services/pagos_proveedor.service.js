const { lock } = require("../utils/transaction.lock");
const pool = require("../config/database");
const pagoModel = require("../models/pago_proveedor.model");
const facturaModel = require("../models/factura_proveedor.model");
const proveedorModel = require("../models/proveedor.model");
const { validateData, validateFiltros } = require("../utils/validators/pago_proveedor.validators");
const { validateId } = require("../utils/validators/common.validators");
const { validateMotivo } = require("../utils/validators/anulacion.validators");
const { createHttpError } = require("../utils/errors/http.error");

const getPagos = async (query) => {
    return await pagoModel.findAll(validateFiltros(query));
};

const getPagoById = async (id) => {
    const pago = await pagoModel.findById(validateId(id));
    if (!pago) {
        throw createHttpError("Pago de proveedor no encontrado", 404);
    }
    return pago;
};

const getPagosByFactura = async (id, query) => {
    id = validateId(id);
    if (!(await facturaModel.findById(id))) {
        throw createHttpError("Factura de proveedor no encontrada", 404);
    }
    return await getPagos({
        ...query,
        id_factura_proveedor: id
    });
};

const getCuentasPorPagar = async (id) => {
    id = validateId(id);
    if (!(await proveedorModel.findById(id))) {
        throw createHttpError("Proveedor no encontrado", 404);
    }
    return await facturaModel.findCuentasPorPagar(id);
};

const createPago = async (data, usuario) => {
    const datosValidados = validateData(data);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await lock(client);
        const factura = await facturaModel.findByIdForUpdate(
            client,
            datosValidados.id_factura_proveedor
        );
        if (!factura) {
            throw createHttpError("Factura de proveedor no encontrada", 404);
        }
        if (factura.estado === "ANULADA") {
            throw createHttpError("No se puede pagar una factura anulada", 409);
        }
        if (Number(factura.importe_ajuste_cierre) > 0) {
            throw createHttpError("La factura está liquidada por ajuste", 409);
        }
        if (factura.historico && datosValidados.fecha_pago < new Date(factura.fecha_corte).toISOString().slice(0,10)) {
            throw createHttpError("El pago anterior al corte pertenece al saldo previo", 400);
        }
        const pago = await pagoModel.create(client, datosValidados);
        if (!pago) {
            throw createHttpError("El monto supera el saldo pendiente de la factura", 409);
        }
        if (data.recibo_mechita === true) {
            await require('./financiacion_mechita.service').financiar(client,'FLETE',pago.id_pago_proveedor,
                datosValidados.fecha_pago,data,usuario);
        }
        const resumen = await facturaModel.findById(factura.id_factura_proveedor, client);
        await client.query("COMMIT");
        return {
            ...pago,
            total_pagado: resumen.total_pagado,
            saldo_pendiente: resumen.saldo_pendiente,
            estado_pago: resumen.estado_pago
        };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

const anularPago = async (id, data) => {
    id = validateId(id);
    const motivo = validateMotivo(data);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await lock(client);
        const original = await pagoModel.findById(id, client);
        if (!original) {
            throw createHttpError("Pago de proveedor no encontrado", 404);
        }
        // Mismo bloqueo que en altas: serializa pagos y anulaciones de la factura.
        const factura = await facturaModel.findByIdForUpdate(client, original.id_factura_proveedor);
        if (Number(factura?.importe_ajuste_cierre) > 0) {
            throw createHttpError("El pago pertenece a una factura liquidada por ajuste", 409);
        }
        const pago = await pagoModel.anular(client, id, motivo);
        if (!pago) {
            throw createHttpError("El pago ya está anulado", 409);
        }
        const resumen = await facturaModel.findById(original.id_factura_proveedor, client);
        await client.query("COMMIT");
        return {
            ...pago,
            total_pagado: resumen.total_pagado,
            saldo_pendiente: resumen.saldo_pendiente,
            estado_pago: resumen.estado_pago
        };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

module.exports = {
    getPagos,
    getPagoById,
    getPagosByFactura,
    getCuentasPorPagar,
    createPago,
    anularPago
};
