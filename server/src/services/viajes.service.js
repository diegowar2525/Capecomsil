const { instanteParaFecha } = require("../utils/vigencias");
const preparacionService = require("./viajes_preparacion.service");
const { lock } = require("../utils/transaction.lock");
const viaticoService = require("./viaticos_chofer.service");
const costoService = require("./costos_viaje.service");
const costoModel = require("../models/costo_viaje.model");
const remuneracionModel = require("../models/remuneracion_chofer.model");
const pool = require("../config/database");
const viajeModel = require("../models/viaje.model");
const tramoModel = require("../models/tramo_viaje.model");
const detalleModel = require("../models/detalle_viaje.model");
const { validateData, validateFiltros } = require("../utils/validators/viaje.validators");
const { validateId, validateDate } = require("../utils/validators/common.validators");
const { validateMotivo } = require("../utils/validators/anulacion.validators");
const { createHttpError } = require("../utils/errors/http.error");
const { validateDecimal } = require("../utils/validators/common.validators");
const historialModel = require("../models/viaje_historial.model");

const createViaje = async (data) => {
    const datosValidados = validateData(data);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await lock(client);
        datosValidados.instante_configuracion = await instanteParaFecha(client, datosValidados.fecha_inicio);
        const { recorrido, tarifas } = await preparacionService.preparar(client, datosValidados);
        const viaje = await viajeModel.create(client, datosValidados);
        const tramos = [];
        for (const tramo of recorrido) {
            tramos.push(await tramoModel.create(client, viaje.id_viaje, tramo));
        }
        for (const detalle of datosValidados.detalles) {
            const tarifa = tarifas.get(detalle);
            await detalleModel.create(client, viaje.id_viaje, detalle, tarifa);
        }
        await remuneracionModel.recalcular(
            client,
            datosValidados.id_chofer,
            datosValidados.fecha_inicio.slice(0, 10)
        );
        await costoService.crearAutomaticos(
            client,
            viaje.id_viaje,
            datosValidados.fecha_inicio.slice(0, 10)
        );
        await viaticoService.recalcular(
            client,
            datosValidados.id_chofer,
            datosValidados.fecha_inicio.slice(0, 10)
        );
        const totales = await viajeModel.getTotales(client, viaje.id_viaje);
        const costos = await costoModel.findByViaje(viaje.id_viaje, client);
        // Misma representación del GET, incluyendo la liquidación vigente calculada.
        const detalles = await detalleModel.findByViaje(viaje.id_viaje, client);
        await client.query("COMMIT");
        return {
            ...viaje,
            ...totales,
            detalles,
            tramos,
            costos
        };
    } catch (error) {
        await client.query("ROLLBACK");
        if (error.code === "22003") {
            throw createHttpError("Los importes del viaje exceden el límite permitido", 400);
        }
        throw error;
    } finally {
        client.release();
    }
};

const getViajes = async (query) => {
    return await viajeModel.findAll(validateFiltros(query));
};

const getViajeById = async (id) => {
    id = validateId(id);
    const viaje = await viajeModel.findById(id);
    if (!viaje) {
        throw createHttpError("Viaje no encontrado", 404);
    }
    return {
        ...viaje,
        costos: await costoModel.findByViaje(id),
        detalles: await detalleModel.findByViaje(id),
        tramos: await tramoModel.findByViaje(id)
    };
};

const anularViaje = async (id, data, idActor = null, corregir = false) => {
    id = validateId(id);
    const motivo = validateMotivo(data);
    const conservarCostos = data.conservar_costos ?? true;
    if (typeof conservarCostos !== 'boolean') throw createHttpError('Conservar costos debe ser verdadero o falso', 400);
    const kilometraje = data.kilometraje_efectivo == null || data.kilometraje_efectivo === '' ? null
        : validateDecimal(data.kilometraje_efectivo, 'kilometraje efectivo', 10, 2);
    if (!conservarCostos && kilometraje !== null) throw createHttpError('No indique kilometraje al declarar que no se generaron costos', 400);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await lock(client);
        const viaje = await viajeModel.findByIdForUpdate(client, id);
        if (!viaje) {
            throw createHttpError("Viaje no encontrado", 404);
        }
        if (viaje.estado === "ANULADO" && !corregir) {
            throw createHttpError("El viaje ya está anulado", 409);
        }
        if (corregir && viaje.estado !== 'ANULADO') throw createHttpError('Solo se corrigen los costos de viajes anulados', 409);
        const detalles = await detalleModel.findByViajeForUpdate(client, id);
        if (
            detalles.some((d) => {
                return d.id_liquidacion !== null;
            })
        ) {
            throw createHttpError(
                "No se puede anular un viaje con entregas asociadas a una liquidación",
                409
            );
        }
        if (data.version != null && Number(data.version) !== viaje.version) throw createHttpError('El viaje fue modificado; vuelva a consultarlo', 409);
        const anterior = { ...viaje, costos: await costoModel.findByViaje(id, client) };
        if (corregir) {
            await client.query('UPDATE viaje SET conservar_costos=$2,kilometraje_efectivo=$3,version=version+1 WHERE id_viaje=$1', [id, conservarCostos, kilometraje]);
        } else await viajeModel.anular(client, id, motivo, conservarCostos, kilometraje);
        if (conservarCostos && !anterior.costos.some(c=>c.tipo_costo==='PEAJE')) {
            await costoModel.createPeaje(client,id);
        }
        if (!conservarCostos) {
            await costoModel.removeByViaje(client, id);
        } else if (kilometraje === null) {
            // La evidencia previa queda en el historial; desconocido no equivale a cero.
            await client.query("DELETE FROM costo_viaje WHERE id_viaje=$1 AND tipo_costo='COMBUSTIBLE'", [id]);
        } else {
            const fuel = await client.query(`UPDATE costo_viaje SET kilometros_aplicados=$2,
                galones_estimados=round($2::numeric*consumo_galones_km_aplicado,6),
                valor=round(round($2::numeric*consumo_galones_km_aplicado,6)*precio_por_galon_aplicado,2),
                descripcion='Consumo calculado sobre kilometraje efectivo de viaje anulado'
                WHERE id_viaje=$1 AND tipo_costo='COMBUSTIBLE'`, [id, kilometraje]);
            if (!fuel.rowCount) {
                const previoHistorial = (await client.query(`SELECT c FROM viaje_historial h,
                    LATERAL jsonb_array_elements(COALESCE(h.anterior->'costos','[]'::jsonb)) c
                    WHERE h.id_viaje=$1 AND c->>'tipo_costo'='COMBUSTIBLE'
                    ORDER BY h.id_historial DESC LIMIT 1`, [id])).rows[0]?.c;
                const previo = previoHistorial || (await client.query(`SELECT c FROM migracion_057_viaje h,
                    LATERAL jsonb_array_elements(h.costos_originales) c
                    WHERE h.id_viaje=$1 AND c->>'tipo_costo'='COMBUSTIBLE' LIMIT 1`, [id])).rows[0]?.c;
                const config = previo ? {
                    id_configuracion_combustible: previo.id_configuracion_combustible,
                    consumo_galones_km: previo.consumo_galones_km_aplicado,
                    precio_por_galon: previo.precio_por_galon_aplicado
                } : (await client.query(`SELECT c.* FROM configuracion_combustible c,viaje v
                    WHERE v.id_viaje=$1 AND c.reemplazada_en IS NULL AND tsrange(c.vigente_desde,c.vigente_hasta,'[)') @>
                    COALESCE(v.instante_configuracion,instante_para_fecha(v.fecha_inicio))`, [id])).rows[0];
                if (!config) throw createHttpError('No existe configuración histórica de combustible para el viaje', 409);
                await costoModel.createCombustible(client, id, config, kilometraje);
            }
        }
        await remuneracionModel.recalcular(
            client,
            viaje.id_chofer,
            viaje.fecha_inicio.slice(0, 10)
        );
        await viaticoService.recalcular(client, viaje.id_chofer, viaje.fecha_inicio.slice(0, 10));
        const resultado = await viajeModel.findById(id, client);
        const entregas = await detalleModel.findByViaje(id, client);
        const tramos = await tramoModel.findByViaje(id, client);
        const costos = await costoModel.findByViaje(id, client);
        if (idActor !== null) await historialModel.create(client, {
            id_viaje: id, id_actor: validateId(idActor), motivo, anterior,
            posterior: { ...resultado, costos }
        });
        await client.query('SET CONSTRAINTS ALL IMMEDIATE');
        await client.query("COMMIT");
        return {
            ...resultado,
            detalles: entregas,
            tramos,
            costos
        };
    } catch (error) {
        await client.query("ROLLBACK");
        if (error.constraint === 'viaje_costos_documentados') throw createHttpError(error.message, 409);
        throw error;
    } finally {
        client.release();
    }
};

module.exports = {
    ultimaUbicacion: ({id_vehiculo, fecha}) => viajeModel.ultimaUbicacion(validateId(id_vehiculo), fecha == null ? null : validateDate(fecha)),
    getViajes,
    getViajeById,
    anularViaje,
    actualizarCostosAnulado: (id, data, actor) => anularViaje(id, data, actor, true),
    createViaje
};
