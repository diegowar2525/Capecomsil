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
 LEFT JOIN LATERAL(SELECT max(a.fecha_hora) ultima_carga FROM abastecimiento_combustible a 
 WHERE a.id_vehiculo=v.id_vehiculo AND a.estado='REGISTRADO' AND a.fecha_hora<=${hoySQL}) a ON true
 LEFT JOIN LATERAL(SELECT consumo_galones_km FROM configuracion_combustible WHERE tsrange(vigente_desde, vigente_hasta, '[)') @> timezone('America/Guayaquil', statement_timestamp())
 ORDER BY vigente_desde DESC LIMIT 1) cf ON true ORDER BY v.placa`)).rows;

const saldoParaViaje = async (client, idVehiculo, fecha, idViaje) => {
    const { rows: [tanque] } = await client.query(`
        SELECT v.capacidad_combustible AS capacidad_galones, c.fecha_inicio::text,
            CASE WHEN c.fecha_inicio <= $2::date
                THEN COALESCE(SUM(m.galones), 0)
            END AS saldo,
            CASE WHEN c.fecha_inicio > $2::date AND c.fecha_inicio <= ${hoySQL}
                THEN COALESCE(SUM(m.galones), 0)
            END AS saldo_actual
        FROM vehiculo v JOIN combustible_control c USING (id_vehiculo)
        LEFT JOIN combustible_movimiento m ON m.id_vehiculo = v.id_vehiculo
            AND m.fecha <= CASE WHEN c.fecha_inicio <= $2::date THEN $2::date ELSE ${hoySQL} END
            AND NOT (c.fecha_inicio <= $2::date AND m.tipo = 'CONSUMO ESTIMADO' AND m.referencia = $3::int
                AND $3::int IS NOT NULL)
        WHERE v.id_vehiculo = $1
        GROUP BY v.capacidad_combustible, c.fecha_inicio
    `, [idVehiculo, fecha, idViaje]);
    return tanque ?? null;
};
const movimientos = async id => {
    id = validateId(id);
    return (await pool.query(`
        WITH movimientos AS (
            SELECT m.*, true AS incluido_en_saldo
            FROM combustible_movimiento m WHERE m.id_vehiculo = $1
            UNION ALL
            SELECT c.id_vehiculo, c.fecha_hora, 'ABASTECIMIENTO', c.id_abastecimiento_combustible,
                c.galones, 'Factura ' || COALESCE(c.numero_comprobante, '—'), false
            FROM abastecimiento_combustible c
            WHERE c.id_vehiculo = $1 AND c.estado = 'REGISTRADO'
                AND NOT EXISTS (
                    SELECT 1 FROM combustible_control apertura
                    WHERE apertura.id_vehiculo = c.id_vehiculo AND apertura.fecha_inicio <= c.fecha_hora
                )
            UNION ALL
            SELECT a.id_vehiculo, a.fecha, 'AJUSTE', a.id_ajuste, a.diferencia, a.motivo, false
            FROM combustible_ajuste a JOIN combustible_control c USING (id_vehiculo)
            WHERE a.id_vehiculo = $1 AND a.anulado_en IS NULL AND a.fecha < c.fecha_inicio
            UNION ALL
            SELECT a.id_vehiculo, a.fecha, 'AJUSTE', a.id_ajuste, 0::numeric, a.motivo, false
            FROM combustible_ajuste a WHERE a.id_vehiculo=$1 AND a.anulado_en IS NOT NULL
        )
        SELECT m.*, m.fecha::text, a.saldo_anterior, a.nivel_real, a.registrado_en, a.anulado_en, u.nombre AS usuario,
            m.fecha > ${hoySQL} AS futuro
        FROM movimientos m
        LEFT JOIN combustible_ajuste a ON m.tipo = 'AJUSTE' AND a.id_ajuste = m.referencia
        LEFT JOIN usuario u ON u.id_usuario = a.id_usuario
        ORDER BY m.fecha DESC, m.tipo, m.referencia DESC
    `, [id])).rows;
};

const validarApertura = async (client, data, capacidad) => {
    const saldo = validateDecimal(data.saldo_inicial, 'Saldo inicial', 8, 4);
    const fecha = validateDate(data.fecha_inicio);
    if (Number(saldo) > Number(capacidad)) throw createHttpError('El saldo supera la capacidad', 400);
    const { rows: [{ hoy }] } = await client.query(`SELECT ${hoySQL}::text hoy`);
    if (fecha > hoy) throw createHttpError('La apertura no puede ser futura', 400);
    return { saldo, fecha };
};

const corregirApertura = async (client, id, fecha, saldo) => {
    // Las cargas y los viajes solo tienen fecha. Conserva la porción del día
    // que ya estaba reflejada al registrar cada medición física.
    await client.query(`
        INSERT INTO combustible_ajuste_recalculo (id_ajuste, movimientos_previos_del_dia)
        SELECT a.id_ajuste, a.saldo_anterior - COALESCE((
            SELECT sum(m.galones)
            FROM combustible_movimiento m
            LEFT JOIN combustible_ajuste anterior ON m.tipo = 'AJUSTE' AND anterior.id_ajuste = m.referencia
            WHERE m.id_vehiculo = a.id_vehiculo
              AND (m.fecha < a.fecha OR (m.fecha = a.fecha AND (
                  m.tipo = 'APERTURA' OR (anterior.registrado_en, anterior.id_ajuste) < (a.registrado_en, a.id_ajuste)
              )))
        ), 0)
        FROM combustible_ajuste a
        WHERE a.id_vehiculo = $1 AND a.anulado_en IS NULL
          AND NOT EXISTS (SELECT 1 FROM combustible_ajuste_recalculo r WHERE r.id_ajuste = a.id_ajuste)
    `, [id]);
    await client.query('UPDATE combustible_control SET fecha_inicio = $2, saldo_inicial = $3 WHERE id_vehiculo = $1',
        [id, fecha, saldo]);
    await client.query(`
        WITH mediciones AS (
            SELECT a.id_ajuste, a.fecha, a.registrado_en, a.nivel_real,
                r.movimientos_previos_del_dia + COALESCE((
                    SELECT sum(m.galones)
                    FROM combustible_movimiento m
                    WHERE m.id_vehiculo = a.id_vehiculo AND m.tipo <> 'AJUSTE'
                      AND (m.fecha < a.fecha OR (m.fecha = a.fecha AND m.tipo = 'APERTURA'))
                ), 0) AS saldo_base
            FROM combustible_ajuste a JOIN combustible_ajuste_recalculo r USING (id_ajuste)
            WHERE a.id_vehiculo = $1 AND a.anulado_en IS NULL AND a.fecha >= $2::date
        ), saldos AS (
            SELECT id_ajuste, saldo_base + COALESCE(
                lag(nivel_real - saldo_base) OVER (ORDER BY fecha, registrado_en, id_ajuste), 0
            ) AS saldo_anterior
            FROM mediciones
        )
        UPDATE combustible_ajuste_recalculo r SET saldo_anterior = s.saldo_anterior
        FROM saldos s WHERE r.id_ajuste = s.id_ajuste
    `, [id, fecha]);
};

// Conserva el orden histórico de las mediciones y su instante real de registro.
// Los movimientos sin hora se consideran anteriores a una medición nueva del mismo día.
const prepararMedicionesExistentes = async (client, id) => {
    await client.query(`
        INSERT INTO combustible_ajuste_recalculo (id_ajuste, movimientos_previos_del_dia)
        SELECT a.id_ajuste,
            a.saldo_anterior
            - COALESCE((SELECT SUM(m.galones) FROM combustible_movimiento m
                WHERE m.id_vehiculo = a.id_vehiculo AND m.tipo <> 'AJUSTE'
                  AND m.fecha <= a.fecha), 0)
            - COALESCE((SELECT SUM(m.galones) FROM combustible_movimiento m
                JOIN combustible_ajuste anterior ON m.tipo = 'AJUSTE' AND m.referencia = anterior.id_ajuste AND anterior.anulado_en IS NULL
                WHERE m.id_vehiculo = a.id_vehiculo AND
                  (anterior.fecha, anterior.registrado_en, anterior.id_ajuste)
                  < (a.fecha, a.registrado_en, a.id_ajuste)), 0)
        FROM combustible_ajuste a
        WHERE a.id_vehiculo = $1 AND a.anulado_en IS NULL
          AND NOT EXISTS (SELECT 1 FROM combustible_ajuste_recalculo r WHERE r.id_ajuste = a.id_ajuste)
    `, [id]);
};

const recalcularMediciones = async (client, id) => {
    const { rows: ajustes } = await client.query(`
        SELECT a.id_ajuste, a.fecha::text AS fecha, a.nivel_real,
               r.movimientos_previos_del_dia AS desplazamiento
        FROM combustible_ajuste a
        JOIN combustible_ajuste_recalculo r USING (id_ajuste)
        JOIN combustible_control c USING (id_vehiculo)
        WHERE a.id_vehiculo = $1 AND a.anulado_en IS NULL AND a.fecha >= c.fecha_inicio
        ORDER BY a.fecha, a.registrado_en, a.id_ajuste
    `, [id]);
    let acumulado = 0;
    for (const ajuste of ajustes) {
        const { rows: [{ base }] } = await client.query(`
            SELECT COALESCE(SUM(galones), 0) AS base
            FROM combustible_movimiento
            WHERE id_vehiculo = $1 AND tipo <> 'AJUSTE' AND fecha <= $2::date
        `, [id, ajuste.fecha]);
        const anterior = Number(base) + acumulado + Number(ajuste.desplazamiento);
        const diferencia = Number(ajuste.nivel_real) - anterior;
        await client.query(`UPDATE combustible_ajuste_recalculo
            SET saldo_anterior = $2 WHERE id_ajuste = $1`, [ajuste.id_ajuste, anterior]);
        acumulado += diferencia;
    }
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
                const { fecha, saldo } = await validarApertura(client, data, capacidad);
                await client.query('UPDATE vehiculo SET capacidad_combustible=$2 WHERE id_vehiculo=$1',[id,capacidad]);
                await client.query('INSERT INTO combustible_control(id_vehiculo,fecha_inicio,saldo_inicial) VALUES($1,$2,$3)', [id, fecha, saldo]);
            }
        } else if (data.accion === 'EDITAR_APERTURA') {
            if (row.fecha_inicio == null) throw createHttpError('Registre primero el saldo inicial', 409);
            const { fecha, saldo } = await validarApertura(client, data, row.capacidad_galones);
            if (fecha !== row.fecha_inicio || Number(saldo) !== Number(row.saldo_inicial)) {
                await corregirApertura(client, id, fecha, saldo);
            }
        } else if (data.accion === 'AJUSTAR') {
            if (row.fecha_inicio == null) throw createHttpError('Configure primero el tanque', 409);
            const nivel = validateDecimal(data.nivel_real, 'Nivel real', 8, 4), motivo = validateOptionalText(data.motivo, 'Motivo', 300);
            if (!motivo || Number(nivel) > Number(row.capacidad_galones)) throw createHttpError('Indique un motivo y un nivel entre cero y la capacidad', 400);
            const fecha = validateDate(data.fecha ?? (await client.query(`SELECT ${hoySQL}::text AS hoy`)).rows[0].hoy);
            const { rows: [{ hoy }] } = await client.query(`SELECT ${hoySQL}::text AS hoy`);
            if (fecha < row.fecha_inicio || fecha > hoy) {
                throw createHttpError('La fecha efectiva debe estar entre la apertura del tanque y hoy', 400);
            }
            // Congelar el desplazamiento histórico antes de incorporar el nuevo ajuste.
            await prepararMedicionesExistentes(client, id);
            const { rows: [nuevo] } = await client.query(`
                INSERT INTO combustible_ajuste
                    (id_vehiculo, fecha, saldo_anterior, nivel_real, motivo, id_usuario)
                VALUES ($1, $2::date, $3, $4, $5, $6)
                RETURNING id_ajuste
            `, [id, fecha, row.saldo, nivel, motivo, usuario]);
            await client.query(`INSERT INTO combustible_ajuste_recalculo
                (id_ajuste, movimientos_previos_del_dia) VALUES ($1, 0)`, [nuevo.id_ajuste]);
            await recalcularMediciones(client, id);
        } else throw createHttpError('Acción inválida', 400);
        await client.query('COMMIT');
        return { ok: true };
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
};

// La modificación conserva el registro original y genera una auditoría inmutable.
// El recálculo y la escritura se realizan bajo el mismo bloqueo transaccional.
const modificarAjuste = async (id, idAjuste, accion, data, usuario) => {
    id = validateId(id); idAjuste = validateId(idAjuste);
    if (!['EDITAR', 'ANULAR'].includes(accion)) throw createHttpError('Acción inválida', 400);
    const client = await pool.connect();
    try {
        await client.query('BEGIN'); await lock(client);
        const { rows: [ajuste] } = await client.query(`
            SELECT a.*, a.fecha::text AS fecha_original, c.fecha_inicio::text AS apertura,
                   v.capacidad_combustible AS capacidad
            FROM combustible_ajuste a JOIN combustible_control c USING (id_vehiculo)
            JOIN vehiculo v USING (id_vehiculo)
            WHERE a.id_ajuste=$1 AND a.id_vehiculo=$2 FOR UPDATE OF a
        `, [idAjuste, id]);
        if (!ajuste) throw createHttpError('Ajuste no encontrado', 404);
        if (ajuste.anulado_en) throw createHttpError('El ajuste ya está anulado', 409);
        await prepararMedicionesExistentes(client, id);
        let fechaNueva = ajuste.fecha_original, nivelNuevo = ajuste.nivel_real, motivoNuevo = ajuste.motivo;
        if (accion === 'EDITAR') {
            fechaNueva = validateDate(data.fecha);
            nivelNuevo = validateDecimal(data.nivel_real, 'Nivel real', 8, 4);
            motivoNuevo = validateOptionalText(data.motivo, 'Motivo', 300);
            const { rows: [{ hoy }] } = await client.query(`SELECT ${hoySQL}::text AS hoy`);
            if (!motivoNuevo || Number(nivelNuevo) > Number(ajuste.capacidad) || fechaNueva < ajuste.apertura || fechaNueva > hoy)
                throw createHttpError('Fecha, motivo o nivel real fuera de rango', 400);
        }
        await client.query(`INSERT INTO combustible_ajuste_auditoria
            (id_ajuste,id_vehiculo,accion,fecha_anterior,nivel_anterior,motivo_anterior,
             fecha_nueva,nivel_nuevo,motivo_nuevo,id_usuario)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
            [idAjuste,id,accion,ajuste.fecha_original,ajuste.nivel_real,ajuste.motivo,
             accion === 'EDITAR' ? fechaNueva : null,accion === 'EDITAR' ? nivelNuevo : null,
             accion === 'EDITAR' ? motivoNuevo : null,usuario]);
        if (accion === 'ANULAR') {
            await client.query(`UPDATE combustible_ajuste SET anulado_en=clock_timestamp(), anulado_por=$2
                WHERE id_ajuste=$1`, [idAjuste,usuario]);
        } else {
            await client.query(`UPDATE combustible_ajuste SET fecha=$2, nivel_real=$3, motivo=$4,
                modificado_en=clock_timestamp(), modificado_por=$5 WHERE id_ajuste=$1`,
                [idAjuste,fechaNueva,nivelNuevo,motivoNuevo,usuario]);
            // Una medición editada se interpreta al cierre de su nueva fecha efectiva.
            await client.query(`UPDATE combustible_ajuste_recalculo
                SET movimientos_previos_del_dia=0 WHERE id_ajuste=$1`,[idAjuste]);
        }
        await recalcularMediciones(client,id);
        await client.query('COMMIT');
        return {ok:true};
    } catch(e) {await client.query('ROLLBACK');throw e;} finally {client.release();}
};
module.exports = { listar, movimientos, guardar, saldoParaViaje, modificarAjuste };
