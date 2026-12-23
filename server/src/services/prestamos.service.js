const { validateMotivo } = require('../utils/validators/anulacion.validators');
const pool = require('../config/database');
const { validateId, validateDate, validateRangoListado, validateOptionalText, validateDecimal } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');

function movimiento(data) {
    const fecha = validateDate(data?.fecha);
    const monto = validateDecimal(data.monto, 'importe', 12, 2);
    if (!Number(monto)) throw createHttpError('El importe debe ser positivo.', 400);
    const medio = data.medio;
    if (!['EFECTIVO','CHEQUE','TRANSFERENCIA'].includes(medio)) throw createHttpError('Medio de pago inválido.', 400);
    const cheque = validateOptionalText(data.numero_cheque, 'cheque', 50);
    if ((medio === 'CHEQUE') !== Boolean(cheque)) throw createHttpError('Indica el número solo para pagos con cheque.', 400);
    return [fecha, monto, medio, cheque || null, validateOptionalText(data.descripcion,'descripción',500)];
}

async function consultar(id, client = pool, query) {
    const {rows} = await client.query(`
        SELECT p.*, (SELECT r.numero FROM recibo_mechita_linea l JOIN recibo_mechita r USING(id_recibo_mechita)
            WHERE l.clave='PRESTAMO:'||p.id_prestamo) numero_recibo,p.fecha::text AS fecha, d.devoluciones, CASE WHEN p.fecha_anulacion IS NULL THEN (p.monto-d.total)::text ELSE '0.00' END saldo,
            CASE WHEN p.fecha_anulacion IS NOT NULL THEN 'ANULADO'
                WHEN p.monto=d.total THEN 'DEVUELTO'
                WHEN p.origen IS NOT NULL AND d.total=0 THEN 'POR VERIFICAR'
                ELSE 'PENDIENTE' END estado
        FROM prestamo p CROSS JOIN LATERAL (
            SELECT COALESCE(sum(monto),0) total, COALESCE(json_agg(r ORDER BY fecha,id_devolucion),'[]') devoluciones
            FROM devolucion_prestamo r WHERE r.id_prestamo=p.id_prestamo
        ) d WHERE ($1::integer IS NULL OR p.id_prestamo=$1)
          AND ($2::date IS NULL OR p.fecha >= $2)
          AND ($3::date IS NULL OR p.fecha <= $3)
        ORDER BY p.fecha DESC,p.id_prestamo DESC
    `,[id == null ? null : validateId(id), ...validateRangoListado(query)]);
    if (id == null) return rows;
    if (!rows.length) throw createHttpError('Préstamo no encontrado.',404);
    return rows[0];
}

async function devolver(client,id,data) {
    const valores = movimiento(data);
    // El bloqueo y la lectura del saldo son sentencias separadas para ver abonos concurrentes.
    await client.query('SELECT id_prestamo FROM prestamo WHERE id_prestamo=$1 FOR UPDATE',[id]);
    const previo = await consultar(id,client);
    if (previo.fecha_anulacion) throw createHttpError('El préstamo está anulado.',409);
    if (valores[0] < previo.fecha) throw createHttpError('La devolución es anterior al préstamo.',400);
    if (Number(valores[1]) > Number(previo.saldo)) throw createHttpError('La devolución supera el saldo.',409);
    await client.query(`INSERT INTO devolucion_prestamo(id_prestamo,fecha,monto,medio,numero_cheque,descripcion)
        VALUES($1,$2,$3,$4,$5,$6)`,[id,...valores]);
}

async function guardar(data, existente, db = pool, usuario) {
    const client = await db.connect();
    try {
        await client.query('BEGIN');
        let id;
        if (existente != null) {
            id = validateId(existente);
            await devolver(client,id,data);
        } else {
            const persona = validateOptionalText(data?.persona,'persona',150);
            if (!persona || !['RECIBIDO','OTORGADO'].includes(data.tipo)) throw createHttpError('Indica persona y tipo de préstamo.',400);
            const resultado = await client.query(`INSERT INTO prestamo(tipo,persona,fecha,monto,medio,numero_cheque,descripcion)
                VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id_prestamo`,[data.tipo,persona,...movimiento(data)]);
            id = resultado.rows[0].id_prestamo;
            if (data.recibo_mechita === true) {
                await require('./financiacion_mechita.service').financiar(client,'PRESTAMO',id,data.fecha,data,usuario);
            }
            if (data.devolucion) await devolver(client,id,{...data.devolucion,monto:data.monto});
        }
        const registro = await consultar(id,client);
        await client.query('COMMIT');
        return registro;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally { client.release(); }
}

async function anular(id, data, usuario, client = pool) {
    const numero = validateId(id);
    const motivo = validateMotivo(data);
    const {rowCount} = await client.query(`
        UPDATE prestamo SET fecha_anulacion=CURRENT_TIMESTAMP, motivo_anulacion=$2, anulado_por=$3
        WHERE id_prestamo=$1 AND fecha_anulacion IS NULL
    `,[numero,motivo,validateId(usuario)]);
    const registro = await consultar(numero,client);
    if (!rowCount) throw createHttpError('El préstamo ya está anulado.',409);
    return registro;
}
module.exports = { consultar, guardar, movimiento, anular };
