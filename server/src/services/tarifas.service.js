const pool = require("../config/database");
const { lock } = require("../utils/transaction.lock");
const { createHttpError } = require("../utils/errors/http.error");
const tarifaModel = require("../models/tarifa.model");
const { validateId, validateData } = require("../utils/validators/tarifa.validators");

const getTarifas = async () => {
    return await tarifaModel.findAll();
};

const getTarifaById = async (id) => {
    const idNumerico = validateId(id);
    const tarifa = await tarifaModel.findById(idNumerico);
    if (!tarifa) {
        throw createHttpError("Tarifa no encontrada", 404);
    }
    return tarifa;
};

const mutar = async (accion) => {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await lock(client);
        const resultado = await accion(client);
        await client.query("COMMIT");
        return resultado;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

const createTarifa = async (data) => {
    const datosValidados = validateData(data);
    return mutar(client => tarifaModel.create(datosValidados, client));
};

const updateTarifa = async (id, data) => {
    const idNumerico = validateId(id);
    const datosValidados = validateData(data);
    const tarifa = await mutar(client => tarifaModel.update(idNumerico, datosValidados, client));
    if (!tarifa) {
        throw createHttpError("Tarifa no encontrada", 404);
    }
    return tarifa;
};

const deleteTarifa = async (id) => {
    const idNumerico = validateId(id);
    const tarifa = await mutar(client => tarifaModel.remove(idNumerico, client));
    if (!tarifa) {
        throw createHttpError("Tarifa no encontrada", 404);
    }
    return tarifa;
};

module.exports = {
    getTarifas,
    getTarifaById,
    createTarifa,
    updateTarifa,
    deleteTarifa
};
