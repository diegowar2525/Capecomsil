const pool = require('../config/database');
const { lock } = require('../utils/transaction.lock');
const { createHttpError } = require("../utils/errors/http.error");
const choferModel = require("../models/chofer.model");
const { validateId } = require("../utils/validators/common.validators");
const { validateData, validarPeriodosAdicionales } = require("../utils/validators/chofer.validators");

const getChoferes = async () => {
    return await choferModel.findAll();
};

const getChoferById = async (id) => {
    const idNumerico = validateId(id);
    const chofer = await choferModel.findById(idNumerico);
    if (!chofer) {
        throw createHttpError("Chofer no encontrado.", 404);
    }
    return chofer;
};

const createChofer = async (data) => {
    const datosValidados = validateData(data);
    if (!datosValidados.fecha_inicio_trabajo) throw createHttpError('La fecha de inicio de trabajo es obligatoria.',400);
    const periodos = validarPeriodosAdicionales(data.periodos_adicionales ?? [], datosValidados.fecha_fin_trabajo);
    if (!periodos.length) return await choferModel.create(datosValidados);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await lock(client);
        const chofer = await choferModel.create(datosValidados, client);
        await choferModel.guardarPeriodosAdicionales(chofer.id_chofer, periodos, [], client);
        const resultado = await choferModel.findById(chofer.id_chofer, client);
        await client.query('COMMIT');
        return resultado;
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
};

const updateChofer = async (id, data) => {
    const idNumerico = validateId(id);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await lock(client);
        const anterior = await choferModel.findById(idNumerico, client);
        if (!anterior) throw createHttpError('Chofer no encontrado.',404);
        const datosValidados = validateData({
            fecha_inicio_trabajo: anterior.fecha_inicio_trabajo,
            fecha_fin_trabajo: anterior.fecha_fin_trabajo,
            ...data
        });
        if (anterior.fecha_inicio_trabajo && !datosValidados.fecha_inicio_trabajo) throw createHttpError('No se puede quitar la fecha de inicio de trabajo.',400);
        const guardados = anterior.periodos_adicionales;
        const periodos = validarPeriodosAdicionales(data.periodos_adicionales ?? guardados, datosValidados.fecha_fin_trabajo);
        if (guardados.some(p => !periodos.some(next => next.fecha_inicio === p.fecha_inicio))) {
            throw createHttpError('Conserva el inicio de los períodos guardados e indica la fecha de fin para cerrarlos.', 400);
        }
        const cambiaron = periodos.length !== guardados.length || periodos.some((p, i) =>
            p.fecha_inicio !== guardados[i].fecha_inicio || p.fecha_fin !== guardados[i].fecha_fin);
        await choferModel.update(idNumerico, datosValidados, client);
        if (cambiaron) await choferModel.guardarPeriodosAdicionales(idNumerico, periodos, guardados, client);
        const chofer = await choferModel.findById(idNumerico, client);
        await client.query('COMMIT');
        return chofer;
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
};

const deleteChofer = async (id) => {
    const idNumerico = validateId(id);
    const chofer = await choferModel.remove(idNumerico);
    if (!chofer) {
        throw createHttpError("Chofer no encontrado.", 404);
    }
    return chofer;
};

module.exports = {
    getChoferes,
    getChoferById,
    createChofer,
    updateChofer,
    deleteChofer
};
