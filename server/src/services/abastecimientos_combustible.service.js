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

const actualizarAbastecimiento = async (id, data) => {
    id = validateId(id);
    const datos = validateData(data);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await lock(client);
        const actual = await abastecimientoCombustibleModel.findByIdForUpdate(client, id);
        if (!actual) throw createHttpError('Abastecimiento no encontrado', 404);
        if (actual.estado !== 'REGISTRADO') throw createHttpError('Solo se pueden editar abastecimientos registrados', 409);
        await validarReferencias(client, datos);
        if (datos.tanque_lleno) {
            const { rows: [vehiculo] } = await client.query(
                'SELECT capacidad_combustible FROM vehiculo WHERE id_vehiculo=$1', [datos.id_vehiculo]
            );
            if (vehiculo?.capacidad_combustible == null)
                throw createHttpError('Configure la capacidad del tanque antes de registrar un abastecimiento como tanque lleno', 409);
        }
        if (datos.kilometraje_odometro !== null &&
            await abastecimientoCombustibleModel.validarOdometro(client, datos, id)) {
            throw createHttpError('La lectura del odómetro contradice otra carga o ya existe una carga en ese instante con ese odómetro', 409);
        }

        const vinculoFactura = (await client.query(
            'SELECT id_factura_proveedor FROM abastecimiento_factura WHERE id_abastecimiento_combustible=$1', [id]
        )).rows[0];
        if (actual.id_recibo_mechita) {
            const { rows: [proveedor] } = await client.query(
                'SELECT upper(btrim(nombre)) AS nombre FROM proveedor WHERE id_proveedor=$1', [datos.id_proveedor]
            );
            if (!proveedor || proveedor.nombre !== 'MECHITA')
                throw createHttpError('Este abastecimiento está vinculado a un recibo de Mechita; conserva ese proveedor para editarlo', 409);
            const { rows: [duplicado] } = await client.query(`
                SELECT 1 FROM recibo_mechita
                WHERE fecha=$1::timestamp::date AND upper(btrim(numero))=upper(btrim($2))
                  AND id_recibo_mechita<>$3
            `, [datos.fecha_hora, datos.numero_comprobante, actual.id_recibo_mechita]);
            if (duplicado) throw createHttpError('Ese recibo de Mechita ya se registró en esa fecha', 409);
            await client.query('UPDATE recibo_mechita SET numero=$2, fecha=$3::timestamp::date WHERE id_recibo_mechita=$1',
                [actual.id_recibo_mechita, datos.numero_comprobante, datos.fecha_hora]);
        } else if (vinculoFactura) {
            const { rows: [proveedor] } = await client.query(
                'SELECT upper(btrim(nombre)) AS nombre FROM proveedor WHERE id_proveedor=$1', [datos.id_proveedor]
            );
            if (!proveedor || proveedor.nombre === 'MECHITA')
                throw createHttpError('Este abastecimiento está vinculado a una factura de proveedor; conserva un proveedor distinto de Mechita para editarlo', 409);
            const { rows: [factura] } = await client.query(`
                SELECT f.*,
                    COALESCE((SELECT sum(p.monto) FROM pago_proveedor p
                        WHERE p.id_factura_proveedor=f.id_factura_proveedor AND p.estado='REGISTRADO'),0) AS pagos_registrados,
                    (SELECT min(p.fecha_pago) FROM pago_proveedor p
                        WHERE p.id_factura_proveedor=f.id_factura_proveedor AND p.estado='REGISTRADO') AS primer_pago
                FROM factura_proveedor f WHERE f.id_factura_proveedor=$1 FOR UPDATE
            `, [vinculoFactura.id_factura_proveedor]);
            if (!factura || factura.estado === 'ANULADA' || factura.historico || Number(factura.importe_ajuste_cierre) > 0)
                throw createHttpError('La factura vinculada no admite edición', 409);
            if (Number(factura.importe_pagado_previo) + Number(factura.pagos_registrados) > Number(datos.monto))
                throw createHttpError('El total no puede ser menor que los pagos ya registrados de la factura', 409);
            const fecha = datos.fecha_hora.slice(0, 10);
            if (factura.primer_pago && fecha > String(factura.primer_pago).slice(0, 10))
                throw createHttpError('La fecha de la factura no puede quedar después de un pago ya registrado', 409);
            const { rows: detalles } = await client.query(`
                SELECT id_detalle_factura_proveedor FROM detalle_factura_proveedor
                WHERE id_factura_proveedor=$1 AND tipo_concepto='SERVICIO' AND id_producto IS NULL
            `, [factura.id_factura_proveedor]);
            const { rows: totalDetalles } = await client.query(
                'SELECT count(*)::int AS total FROM detalle_factura_proveedor WHERE id_factura_proveedor=$1',
                [factura.id_factura_proveedor]);
            if (detalles.length !== 1 || totalDetalles[0].total !== 1)
                throw createHttpError('La factura vinculada ya tiene detalles adicionales y no se puede editar desde abastecimientos', 409);
            await client.query(`UPDATE detalle_factura_proveedor SET cantidad=1, precio_unitario=$2, descuento=0,
                subtotal=$2, porcentaje_impuesto=0, impuesto=0, total_linea=$2
                WHERE id_detalle_factura_proveedor=$1`, [detalles[0].id_detalle_factura_proveedor, datos.monto]);
            await client.query(`UPDATE factura_proveedor SET id_proveedor=$2, numero_factura=$3,
                fecha_emision=$4::timestamp::date, total=$5, subtotal=$5, descuento_total=0, impuestos=0,
                fecha_vencimiento=CASE WHEN fecha_vencimiento IS NOT NULL AND fecha_vencimiento<$4::timestamp::date
                    THEN $4::timestamp::date ELSE fecha_vencimiento END,
                importe_final_sin_desglose=true WHERE id_factura_proveedor=$1`,
                [factura.id_factura_proveedor, datos.id_proveedor, datos.numero_comprobante, datos.fecha_hora, datos.monto]);
        } else {
            throw createHttpError('No se encontró el documento vinculado al abastecimiento', 409);
        }
        if (!await abastecimientoCombustibleModel.update(client, id, datos))
            throw createHttpError('El abastecimiento ya no está disponible para edición', 409);
        const resultado = await abastecimientoCombustibleModel.findById(id, client);
        await client.query('COMMIT');
        return resultado;
    } catch (error) {
        await client.query('ROLLBACK');
        if (error.code === '23505') throw createHttpError('Ya existe una factura de ese proveedor con ese número', 409);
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
    actualizarAbastecimiento,
    anularAbastecimiento
};
