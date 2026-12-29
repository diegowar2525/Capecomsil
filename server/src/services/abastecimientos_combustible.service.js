const { facturaYPago } = require('./documento_operativo.service');
const pool = require("../config/database");
const abastecimientoCombustibleModel = require("../models/abastecimiento_combustible.model");
const { validarReferencias } = require("./referencias_operativas.service");
const { lock } = require("../utils/transaction.lock");
const {
    validateData,
    validateFiltros
} = require("../utils/validators/abastecimiento_combustible.validators");
const { validateId } = require("../utils/validators/common.validators");
const { validateMotivo } = require("../utils/validators/anulacion.validators");
const { createHttpError } = require("../utils/errors/http.error");

const getAbastecimientos = async (query) => {
    return abastecimientoCombustibleModel.findAll(validateFiltros(query));
};

const getAbastecimientoById = async (id) => {
    const carga = await abastecimientoCombustibleModel.findById(validateId(id));
    if (!carga) {
        throw createHttpError("Abastecimiento no encontrado", 404);
    }
    return carga;
};

const createAbastecimiento = async (data, usuario) => {
    const datosValidados = validateData(data);
    const fechaOperativa = datosValidados.fecha_hora.slice(0, 10);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await lock(client);
        await validarReferencias(client, datosValidados);
        if (datosValidados.tanque_lleno) {
            const { rows: [vehiculo] } = await client.query(
                'SELECT capacidad_combustible FROM vehiculo WHERE id_vehiculo=$1',
                [datosValidados.id_vehiculo]
            );
            if (vehiculo?.capacidad_combustible == null) {
                throw createHttpError('Configure la capacidad del tanque antes de registrar un abastecimiento como tanque lleno', 409);
            }
        }
        if (datosValidados.kilometraje_odometro !== null
            && await abastecimientoCombustibleModel.validarOdometro(client, datosValidados)) {
            throw createHttpError(
                "La lectura del odómetro contradice otra carga o ya existe una carga en ese instante con ese odómetro",
                409
            );
        }
        const monto = datosValidados.monto;
        const recibo = data.recibo_mechita === true
            ? await require('./recibo_mechita.service').registrar(client, datosValidados.numero_comprobante, fechaOperativa, usuario, data)
            : null;
        const factura = recibo ? null : await facturaYPago(client, {
            ...data, fecha: fechaOperativa,
            numero_factura: datosValidados.numero_comprobante
        }, [{ descripcion: 'Abastecimiento de combustible', importe: monto }]);
        const nuevo = await abastecimientoCombustibleModel.create(client, datosValidados);
        if (recibo) await client.query('UPDATE abastecimiento_combustible SET id_recibo_mechita=$1 WHERE id_abastecimiento_combustible=$2',
            [recibo, nuevo.id_abastecimiento_combustible]);
        else await client.query('INSERT INTO abastecimiento_factura VALUES($1,$2)',
            [nuevo.id_abastecimiento_combustible, factura.id_factura_proveedor]);
        const carga = await abastecimientoCombustibleModel.findById(
            nuevo.id_abastecimiento_combustible,
            client
        );
        await client.query("COMMIT");
        return carga;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

const anularAbastecimiento = async (id, data) => {
    id = validateId(id);
    const motivo = validateMotivo(data);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await lock(client);
        const carga = await abastecimientoCombustibleModel.findById(id, client);
        if (!carga) {
            throw createHttpError("Abastecimiento no encontrado", 404);
        }
        if (carga.estado !== 'REGISTRADO') throw createHttpError('El abastecimiento ya está anulado', 409);
        const vinculo = (await client.query('SELECT * FROM abastecimiento_factura WHERE id_abastecimiento_combustible=$1', [id])).rows[0];
        if (vinculo) {
            await client.query('SELECT 1 FROM factura_proveedor WHERE id_factura_proveedor=$1 FOR UPDATE', [vinculo.id_factura_proveedor]);
            if ((await client.query("SELECT 1 FROM pago_proveedor WHERE id_factura_proveedor=$1 AND estado='REGISTRADO'", [vinculo.id_factura_proveedor])).rowCount)
                throw createHttpError('Anule primero los pagos de la factura del abastecimiento', 409);
            await abastecimientoCombustibleModel.anular(client, id, motivo);
            await client.query("UPDATE factura_proveedor SET estado='ANULADA',motivo_anulacion=$2,fecha_anulacion=CURRENT_TIMESTAMP WHERE id_factura_proveedor=$1", [vinculo.id_factura_proveedor, motivo]);
        }
        if (!vinculo && !(await abastecimientoCombustibleModel.anular(client, id, motivo))) {
            throw createHttpError("El abastecimiento ya está anulado", 409);
        }
        const resultado = await abastecimientoCombustibleModel.findById(id, client);
        await client.query("COMMIT");
        return resultado;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

module.exports = {
    getAbastecimientos,
    getAbastecimientoById,
    createAbastecimiento,
    anularAbastecimiento
};
