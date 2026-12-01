const pool = require('../config/database');
const { lock } = require('../utils/transaction.lock');
const { validateId, validateDecimal, validateOptionalText, validateDate } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');
const hoySQL = "(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date";
const listar = async (client = pool) => (await client.query(`SELECT v.id_vehiculo,v.placa,v.capacidad_combustible AS capacidad_galones,c.fecha_inicio::text,c.saldo_inicial,
 CASE WHEN c.id_vehiculo IS NOT NULL THEN COALESCE(m.saldo,0) END saldo,
 a.ultima_carga::text,cf.consumo_galones_km,
 CASE WHEN cf.consumo_galones_km>0 THEN m.saldo/cf.consumo_galones_km END autonomia,
 m.saldo*100/NULLIF(v.capacidad_combustible,0) porcentaje
 FROM vehiculo v LEFT JOIN combustible_control c USING(id_vehiculo)
 LEFT JOIN LATERAL(SELECT sum(galones) saldo FROM combustible_movimiento WHERE id_vehiculo=v.id_vehiculo AND fecha<=${hoySQL}) m ON true
 LEFT JOIN LATERAL(SELECT max(a.fecha_hora) ultima_carga FROM abastecimiento_combustible a JOIN gasto g USING(id_gasto)
 WHERE a.id_vehiculo=v.id_vehiculo AND g.estado='REGISTRADO' AND a.fecha_hora<=${hoySQL}) a ON true
 LEFT JOIN LATERAL(SELECT consumo_galones_km FROM configuracion_combustible WHERE tsrange(vigente_desde, vigente_hasta, '[)') @> timezone('America/Guayaquil', statement_timestamp())
 ORDER BY vigente_desde DESC LIMIT 1) cf ON true ORDER BY v.placa`)).rows;
const movimientos = async id => {
    id = validateId(id);
    return (await pool.query(`SELECT m.*,m.fecha::text,a.saldo_anterior,a.nivel_real,a.registrado_en,u.nombre usuario,
 m.fecha>${hoySQL} futuro
 FROM combustible_movimiento m LEFT JOIN combustible_ajuste a ON m.tipo='AJUSTE' AND a.id_ajuste=m.referencia
 LEFT JOIN usuario u ON u.id_usuario=a.id_usuario WHERE m.id_vehiculo=$1 ORDER BY m.fecha DESC,m.tipo,m.referencia DESC`, [id])).rows;
};
const guardar = async (id, data, usuario) => {
    id = validateId(id);
    const client = await pool.connect();
    try {
        await client.query('BEGIN'); await lock(client);
        const row = (await listar(client)).find(r => r.id_vehiculo === id);
        if (!row) throw createHttpError('Vehículo no encontrado', 404);
        if (data.accion === 'CONFIGURAR') {
            const capacidad = validateDecimal(data.capacidad_galones ?? row.capacidad_galones, 'Capacidad', 8, 4);
            if (Number(capacidad) <= 0) throw createHttpError('La capacidad debe ser positiva', 400);
            if (row.fecha_inicio != null) {
                if (Number(capacidad) < Number(row.saldo)) throw createHttpError('La capacidad no puede ser menor que el saldo; registre primero el nivel real', 400);
                await client.query('UPDATE vehiculo SET capacidad_combustible=$2 WHERE id_vehiculo=$1', [id, capacidad]);
            } else {
                const saldo = validateDecimal(data.saldo_inicial, 'Saldo inicial', 8, 4), fecha = validateDate(data.fecha_inicio);
                if (Number(saldo) > Number(capacidad)) throw createHttpError('El saldo supera la capacidad', 400);
                const hoy = (await client.query(`SELECT ${hoySQL}::text hoy`)).rows[0].hoy;
                if (fecha > hoy) throw createHttpError('La apertura no puede ser futura', 400);
                await client.query('UPDATE vehiculo SET capacidad_combustible=$2 WHERE id_vehiculo=$1',[id,capacidad]);
                await client.query('INSERT INTO combustible_control(id_vehiculo,fecha_inicio,saldo_inicial) VALUES($1,$2,$3)', [id, fecha, saldo]);
            }
        } else if (data.accion === 'AJUSTAR') {
            if (row.fecha_inicio == null) throw createHttpError('Configure primero el tanque', 409);
            const nivel = validateDecimal(data.nivel_real, 'Nivel real', 8, 4), motivo = validateOptionalText(data.motivo, 'Motivo', 300);
            if (!motivo || Number(nivel) > Number(row.capacidad_galones)) throw createHttpError('Indique un motivo y un nivel entre cero y la capacidad', 400);
            await client.query('INSERT INTO combustible_ajuste(id_vehiculo,saldo_anterior,nivel_real,motivo,id_usuario) VALUES($1,$2,$3,$4,$5)', [id, row.saldo, nivel, motivo, usuario]);
        } else throw createHttpError('Acción inválida', 400);
        await client.query('COMMIT');
        return { ok: true };
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
};
module.exports = { listar, movimientos, guardar };
