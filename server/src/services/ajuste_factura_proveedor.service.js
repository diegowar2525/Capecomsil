const pool = require('../config/database');
const facturaModel = require('../models/factura_proveedor.model');
const { validateId } = require('../utils/validators/common.validators');
const { validateMotivo } = require('../utils/validators/anulacion.validators');
const { createHttpError } = require('../utils/errors/http.error');

async function cerrarPorAjuste(id, data, usuario) {
    id = validateId(id);
    const motivo = validateMotivo(data);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const factura = await facturaModel.findByIdForUpdate(client, id);
        if (!factura) throw createHttpError('Factura de proveedor no encontrada', 404);
        const { rows: [ajuste] } = await client.query(`
            WITH saldo AS (
                SELECT f.total - f.importe_pagado_previo - COALESCE(SUM(p.monto), 0) pendiente
                FROM factura_proveedor f LEFT JOIN pago_proveedor p
                    ON p.id_factura_proveedor = f.id_factura_proveedor AND p.estado = 'REGISTRADO'
                WHERE f.id_factura_proveedor = $1 GROUP BY f.id_factura_proveedor
            )
            UPDATE factura_proveedor f
            SET importe_ajuste_cierre = saldo.pendiente, fecha_ajuste_cierre = CURRENT_TIMESTAMP,
                motivo_ajuste_cierre = $2, usuario_ajuste_cierre = $3
            FROM saldo
            WHERE f.id_factura_proveedor = $1 AND f.estado = 'REGISTRADA'
              AND f.importe_ajuste_cierre = 0 AND saldo.pendiente > 0 AND saldo.pendiente * 20 < f.total
            RETURNING f.importe_ajuste_cierre, f.fecha_ajuste_cierre, f.motivo_ajuste_cierre
        `, [id, motivo, usuario]);
        if (!ajuste) throw createHttpError('La factura debe estar registrada y tener un saldo mayor que cero y menor al 5 %', 409);
        await client.query('COMMIT');
        return ajuste;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

module.exports = { cerrarPorAjuste };
