const pool = require("../config/database");
const modalidadTarifaModel = require("../models/modalidad_tarifa.model");
const gasolineraModel = require("../models/gasolinera.model");
const { lock } = require("../utils/transaction.lock");
const { validateData, validateFiltros } = require("../utils/validators/modalidad_tarifa.validators");
const { validateId } = require("../utils/validators/common.validators");
const { createHttpError } = require("../utils/errors/http.error");

const findAll = async (query) => {
    const idGasolinera = validateFiltros(query);
    return modalidadTarifaModel.findAll(idGasolinera);
};

const create = async (data) => {
    const datosValidados = validateData(data);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await lock(client);

        if (!await gasolineraModel.findById(datosValidados.id_gasolinera, client)) {
            throw createHttpError("La gasolinera no existe", 400);
        }
        const { rows } = await client.query("SELECT timezone('America/Guayaquil', clock_timestamp())::text AS instante");
        const anterior = await modalidadTarifaModel.findVigente(client, datosValidados.id_gasolinera, rows[0].instante);
        if (anterior?.modalidad === datosValidados.modalidad) {
            throw createHttpError("Esa modalidad ya está vigente", 409);
        }
        const resultado = await modalidadTarifaModel.create(client, datosValidados);

        await client.query("COMMIT");
        return resultado;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

const close = async (id) => {
    const idModalidad = validateId(id);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await lock(client);
        const modalidad = await modalidadTarifaModel.close(client, idModalidad);
        if (!modalidad) throw createHttpError("Solo se puede cerrar una modalidad vigente.", 409);
        await client.query("COMMIT");
        return modalidad;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

module.exports = { findAll, create, close };
