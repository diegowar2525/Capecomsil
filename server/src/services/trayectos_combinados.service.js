const pool = require('../config/database');
const model = require('../models/trayecto.model');
const { validateData } = require('../utils/validators/trayecto.validators');
const { validateId, validateDecimal } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');
const { lock } = require('../utils/transaction.lock');
const { validarPeaje, guardarPeaje, guardarViatico } = require('./trayecto_peaje.service');
const inversos = (a,b) => ['terminal','gasolinera'].every(t => a[`id_${t}_origen`] === b[`id_${t}_destino`] && a[`id_${t}_destino`] === b[`id_${t}_origen`]);
async function guardar(id, body, eliminar = false, permisos = []) {
    const ids = id ? [validateId(id), ...(body.id_vuelta ? [validateId(body.id_vuelta)] : [])] : [];
    if (new Set(ids).size !== ids.length) throw createHttpError('Los sentidos deben ser distintos',400);
    const ida = eliminar ? null : validateData(body.ida);
    const vuelta = !eliminar && body.vuelta ? validateData(body.vuelta) : null;
    const peajes = eliminar ? [] : [body.ida, body.vuelta].map(r => r && Object.hasOwn(r, 'peaje') ? validarPeaje(r.peaje) : undefined);
    const viatico = eliminar || !Object.hasOwn(body, 'viatico') ? undefined
        : body.viatico === null || body.viatico === '' ? null : validateDecimal(body.viatico, 'viático', 10, 2);
    if (vuelta && !inversos(ida,vuelta)) throw createHttpError('La vuelta debe invertir origen y destino',400);
    if (!eliminar && ids.length === 2 && !vuelta) throw createHttpError('La edición debe incluir ambos sentidos',400);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await lock(client);
        if (ids.length) {
            const actuales = (await client.query('SELECT * FROM trayecto WHERE id_trayecto=ANY($1::int[]) ORDER BY id_trayecto FOR UPDATE',[ids])).rows;
            if (actuales.length !== ids.length) throw createHttpError('El trayecto ya no existe. Actualiza el listado.',409);
            if (actuales.length === 2 && !inversos(actuales[0],actuales[1])) throw createHttpError('Los trayectos ya no constituyen ida y vuelta. Actualiza el listado.',409);
        }
        const result = [];
        if (eliminar) { for (const key of ids) result.push(await model.remove(key,client)); }
        else {
            result.push(id ? await model.update(ids[0],ida,client) : await model.create(ida,client));
            if (vuelta) result.push(ids[1] ? await model.update(ids[1],vuelta,client) : await model.create(vuelta,client));
            for (let i = 0; i < result.length; i++) {
                if (peajes[i] !== undefined) await guardarPeaje(client, result[i].id_trayecto, peajes[i], permisos);
            }
            if (viatico !== undefined) {
                const salida = result.find(r => r.id_terminal_origen && r.id_gasolinera_destino);
                if (!salida) throw createHttpError('El viático se configura en una ruta de terminal a gasolinera.', 400);
                await guardarViatico(client, salida.id_trayecto, viatico, permisos);
            }
        }
        await client.query('COMMIT');
        return result;
    } catch(e) { await client.query('ROLLBACK'); throw e; }
    finally { client.release(); }
}
module.exports = { guardar };
