const pool = require('../config/database');
const { lock } = require('../utils/transaction.lock');
const { validateId, validateDecimal, validateOptionalText, validateDate, validateDateTime } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');
const hoySQL = "(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date";
const resolverFechaHoraAjuste = async (client, data) => {
    if (data.fecha_hora != null) return validateDateTime(data.fecha_hora);
    const fecha = validateDate(data.fecha ?? (await client.query(`SELECT ${hoySQL}::text AS hoy`)).rows[0].hoy);
    const { rows: [{ fecha_hora }] } = await client.query(
        `SELECT to_char(instante_para_fecha($1::date), 'YYYY-MM-DD"T"HH24:MI:SS.US') AS fecha_hora`, [fecha]);
    return fecha_hora;
};
const validarInstanteAjuste = async (client, fechaHora, fechaApertura) => {
    const fecha = fechaHora.slice(0, 10);
    const { rows: [{ hoy, permitido }] } = await client.query(`
        SELECT ${hoySQL}::text AS hoy,
               $1::timestamp <= timezone('America/Guayaquil', statement_timestamp()) AS permitido
    `, [fechaHora]);
    if (fecha < fechaApertura || fecha > hoy || !permitido) {
        throw createHttpError('La fecha y hora efectiva deben estar entre la apertura del tanque y el momento actual', 400);
    }
    return fecha;
};
const listar = async (client = pool) => (await client.query(`SELECT v.id_vehiculo,v.placa,v.capacidad_combustible AS capacidad_galones,c.fecha_inicio::text,c.saldo_inicial,
 CASE WHEN c.id_vehiculo IS NOT NULL THEN m.saldo END saldo,
 a.ultima_carga,cf.consumo_galones_km,
 CASE WHEN cf.consumo_galones_km>0 THEN m.saldo/cf.consumo_galones_km END autonomia,
 m.saldo*100/NULLIF(v.capacidad_combustible,0) porcentaje
 FROM vehiculo v LEFT JOIN combustible_control c USING(id_vehiculo)
 LEFT JOIN LATERAL (SELECT saldo_combustible_hasta(v.id_vehiculo, timezone('America/Guayaquil', statement_timestamp())) saldo) m ON true
 LEFT JOIN LATERAL(SELECT to_char(max(a.fecha_hora_exacta),'YYYY-MM-DD"T"HH24:MI:SS') ultima_carga FROM abastecimiento_combustible a
 WHERE a.id_vehiculo=v.id_vehiculo AND a.estado='REGISTRADO' AND a.fecha_hora_exacta<=timezone('America/Guayaquil', statement_timestamp())) a ON true
 LEFT JOIN LATERAL(SELECT consumo_galones_km FROM configuracion_combustible WHERE reemplazada_en IS NULL
     AND tsrange(vigente_desde, vigente_hasta, '[)') @> timezone('America/Guayaquil', statement_timestamp())
 ORDER BY vigente_desde DESC LIMIT 1) cf ON true ORDER BY v.placa`)).rows;

const saldoParaViaje = async (client, idVehiculo, fecha, idViaje) => {
    const { rows: [tanque] } = await client.query(`
        SELECT v.capacidad_combustible AS capacidad_galones, c.fecha_inicio::text,
            CASE WHEN c.fecha_inicio <= $2::date
                THEN saldo_combustible_hasta(
                    v.id_vehiculo,
                    instante_para_fecha($2::date),
                    $3::int
                )
            END AS saldo,
            CASE WHEN c.fecha_inicio > $2::date AND c.fecha_inicio <= ${hoySQL}
                THEN saldo_combustible_hasta(v.id_vehiculo, timezone('America/Guayaquil', statement_timestamp()), $3::int)
            END AS saldo_actual
        FROM vehiculo v JOIN combustible_control c USING (id_vehiculo)
        WHERE v.id_vehiculo = $1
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
        SELECT m.id_vehiculo,
            CASE WHEN m.tipo = 'ABASTECIMIENTO' THEN to_char(c.fecha_hora_exacta, 'YYYY-MM-DD"T"HH24:MI:SS.US')
                WHEN m.tipo = 'AJUSTE' THEN to_char(a.fecha_hora_exacta, 'YYYY-MM-DD"T"HH24:MI:SS.US')
                ELSE m.fecha::text END AS fecha,
            m.tipo, m.referencia, m.galones, m.descripcion, m.incluido_en_saldo,
            c.tanque_lleno,
            CASE WHEN c.tanque_lleno THEN v.capacidad_combustible ELSE a.nivel_real END AS nivel_real,
            a.saldo_anterior, a.registrado_en, a.anulado_en, u.nombre AS usuario,
            CASE WHEN m.tipo = 'ABASTECIMIENTO'
                THEN c.fecha_hora_exacta > timezone('America/Guayaquil', statement_timestamp())
                WHEN m.tipo = 'AJUSTE'
                THEN a.fecha_hora_exacta > timezone('America/Guayaquil', statement_timestamp())
                ELSE m.fecha > ${hoySQL} END AS futuro
        FROM movimientos m
        LEFT JOIN abastecimiento_combustible c ON m.tipo = 'ABASTECIMIENTO' AND c.id_abastecimiento_combustible = m.referencia
        LEFT JOIN vehiculo v ON v.id_vehiculo = m.id_vehiculo
        LEFT JOIN combustible_ajuste a ON m.tipo = 'AJUSTE' AND a.id_ajuste = m.referencia
        LEFT JOIN usuario u ON u.id_usuario = a.id_usuario
        ORDER BY COALESCE(c.fecha_hora_exacta, a.fecha_hora_exacta, m.fecha::timestamp) DESC, m.tipo, m.referencia DESC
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

const prepararMedicionesExistentes = async (client, id) => {
    // Recupera qué movimientos del día ya estaban reflejados en cada lectura
    // a partir del saldo aplicado, incluso si lo escribió un recálculo anterior.
    await client.query(`
        INSERT INTO combustible_ajuste_recalculo (id_ajuste, movimientos_previos_del_dia)
        SELECT a.id_ajuste, COALESCE(r.saldo_anterior, a.saldo_anterior) - COALESCE((
            SELECT sum(m.galones)
            FROM combustible_movimiento m
            LEFT JOIN combustible_ajuste anterior ON m.tipo = 'AJUSTE' AND anterior.id_ajuste = m.referencia
            WHERE m.id_vehiculo = a.id_vehiculo
              AND (m.fecha < a.fecha OR (m.fecha = a.fecha AND (
                  m.tipo = 'APERTURA' OR (anterior.registrado_en, anterior.id_ajuste) < (a.registrado_en, a.id_ajuste)
              )))
        ), 0)
        FROM combustible_ajuste a
        JOIN combustible_control c USING (id_vehiculo)
        LEFT JOIN combustible_ajuste_recalculo r USING (id_ajuste)
        WHERE a.id_vehiculo = $1 AND a.anulado_en IS NULL
          AND (a.fecha >= c.fecha_inicio OR r.id_ajuste IS NULL)
        ON CONFLICT (id_ajuste) DO UPDATE SET movimientos_previos_del_dia = EXCLUDED.movimientos_previos_del_dia
    `, [id]);
};

const establecerMedicionAlCierre = async (client, idAjuste) => {
    await client.query(`
        INSERT INTO combustible_ajuste_recalculo (id_ajuste, movimientos_previos_del_dia)
        SELECT a.id_ajuste, COALESCE((
            SELECT SUM(m.galones)
            FROM combustible_movimiento m
            WHERE m.id_vehiculo = a.id_vehiculo AND m.fecha = a.fecha
              AND m.tipo NOT IN ('APERTURA', 'AJUSTE')
        ), 0)
        FROM combustible_ajuste a WHERE a.id_ajuste = $1
        ON CONFLICT (id_ajuste) DO UPDATE SET movimientos_previos_del_dia = EXCLUDED.movimientos_previos_del_dia
    `, [idAjuste]);
};

const recalcularMediciones = async (client, id) => {
    await client.query(`
        INSERT INTO combustible_ajuste_recalculo (id_ajuste, movimientos_previos_del_dia, saldo_anterior)
        SELECT a.id_ajuste, 0,
            saldo_combustible_hasta(
                a.id_vehiculo,
                instante_para_fecha(a.fecha),
                NULL,
                a.id_ajuste
            )
        FROM combustible_ajuste a JOIN combustible_control c USING (id_vehiculo)
        WHERE a.id_vehiculo = $1 AND a.anulado_en IS NULL AND a.fecha >= c.fecha_inicio
        ON CONFLICT (id_ajuste) DO UPDATE SET saldo_anterior = EXCLUDED.saldo_anterior
    `, [id]);
};

const corregirApertura = async (client, id, fecha, saldo) => {
    await prepararMedicionesExistentes(client, id);
    await client.query('UPDATE combustible_control SET fecha_inicio = $2, saldo_inicial = $3 WHERE id_vehiculo = $1',
        [id, fecha, saldo]);
    await recalcularMediciones(client, id);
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
            const fechaHora = await resolverFechaHoraAjuste(client, data);
            const fecha = await validarInstanteAjuste(client, fechaHora, row.fecha_inicio);
            // Congelar el desplazamiento histórico antes de incorporar el nuevo ajuste.
            await prepararMedicionesExistentes(client, id);
            const { rows: [nuevo] } = await client.query(`
                INSERT INTO combustible_ajuste
                    (id_vehiculo, fecha, fecha_hora_exacta, saldo_anterior, nivel_real, motivo, id_usuario)
                VALUES ($1, $2::date, $3::timestamp, $4, $5, $6, $7)
                RETURNING id_ajuste
            `, [id, fecha, fechaHora, row.saldo, nivel, motivo, usuario]);
            await establecerMedicionAlCierre(client, nuevo.id_ajuste);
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
            SELECT a.*, a.fecha::text AS fecha_original,
                   to_char(a.fecha_hora_exacta, 'YYYY-MM-DD"T"HH24:MI:SS.US') AS fecha_hora_original,
                   c.fecha_inicio::text AS apertura,
                   v.capacidad_combustible AS capacidad
            FROM combustible_ajuste a JOIN combustible_control c USING (id_vehiculo)
            JOIN vehiculo v USING (id_vehiculo)
            WHERE a.id_ajuste=$1 AND a.id_vehiculo=$2 FOR UPDATE OF a
        `, [idAjuste, id]);
        if (!ajuste) throw createHttpError('Ajuste no encontrado', 404);
        if (ajuste.anulado_en) throw createHttpError('El ajuste ya está anulado', 409);
        await prepararMedicionesExistentes(client, id);
        let fechaNueva = ajuste.fecha_original, fechaHoraNueva = ajuste.fecha_hora_original,
            nivelNuevo = ajuste.nivel_real, motivoNuevo = ajuste.motivo;
        if (accion === 'EDITAR') {
            fechaHoraNueva = await resolverFechaHoraAjuste(client, data);
            fechaNueva = await validarInstanteAjuste(client, fechaHoraNueva, ajuste.apertura);
            nivelNuevo = validateDecimal(data.nivel_real, 'Nivel real', 8, 4);
            motivoNuevo = validateOptionalText(data.motivo, 'Motivo', 300);
            if (!motivoNuevo || Number(nivelNuevo) > Number(ajuste.capacidad))
                throw createHttpError('Fecha, motivo o nivel real fuera de rango', 400);
        }
        await client.query(`INSERT INTO combustible_ajuste_auditoria
            (id_ajuste,id_vehiculo,accion,fecha_anterior,fecha_hora_anterior,nivel_anterior,motivo_anterior,
             fecha_nueva,fecha_hora_nueva,nivel_nuevo,motivo_nuevo,id_usuario)
            VALUES ($1,$2,$3,$4,$5::timestamp,$6,$7,$8,$9::timestamp,$10,$11,$12)`,
            [idAjuste,id,accion,ajuste.fecha_original,ajuste.fecha_hora_original,ajuste.nivel_real,ajuste.motivo,
             accion === 'EDITAR' ? fechaNueva : null,accion === 'EDITAR' ? fechaHoraNueva : null,
             accion === 'EDITAR' ? nivelNuevo : null,accion === 'EDITAR' ? motivoNuevo : null,usuario]);
        if (accion === 'ANULAR') {
            await client.query(`UPDATE combustible_ajuste SET anulado_en=clock_timestamp(), anulado_por=$2
                WHERE id_ajuste=$1`, [idAjuste,usuario]);
        } else {
            await client.query(`UPDATE combustible_ajuste SET fecha=$2, fecha_hora_exacta=$3::timestamp,
                nivel_real=$4, motivo=$5,
                modificado_en=clock_timestamp(), modificado_por=$6 WHERE id_ajuste=$1`,
                [idAjuste,fechaNueva,fechaHoraNueva,nivelNuevo,motivoNuevo,usuario]);
            // Una medición editada se interpreta al cierre de su nueva fecha efectiva.
            await establecerMedicionAlCierre(client, idAjuste);
        }
        await recalcularMediciones(client,id);
        await client.query('COMMIT');
        return {ok:true};
    } catch(e) {await client.query('ROLLBACK');throw e;} finally {client.release();}
};
module.exports = { listar, movimientos, guardar, saldoParaViaje, modificarAjuste };
