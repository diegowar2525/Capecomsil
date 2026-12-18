const pool = require('../config/database');
const proveedorModel = require('../models/factura_proveedor.model');
const clienteModel = require('../models/factura_cliente.model');
const { validateId } = require('../utils/validators/common.validators');
const { validateMotivo } = require('../utils/validators/anulacion.validators');
const { createHttpError } = require('../utils/errors/http.error');
const { lock } = require('../utils/transaction.lock');

const documentos = {
    proveedor: { modelo: proveedorModel, tabla: 'factura_proveedor', pago: 'pago_proveedor', clave: 'id_factura_proveedor', total: 'total' },
    cliente: { modelo: clienteModel, tabla: 'factura', pago: 'pago', clave: 'id_factura', total: 'valor_neto' }
};

async function cerrarPorAjuste(tipo, id, data, usuario) {
    const { modelo, tabla, pago, clave, total } = documentos[tipo];
    id = validateId(id);
    const motivo = validateMotivo(data);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        if (tipo === 'cliente') await lock(client);
        const factura = await modelo.findByIdForUpdate(client, id);
        if (!factura) throw createHttpError('Factura no encontrada', 404);
        const { rows: [ajuste] } = await client.query(`
            WITH saldo AS (
                SELECT f.${total} - f.importe_pagado_previo - COALESCE(SUM(p.monto), 0) pendiente
                FROM ${tabla} f LEFT JOIN ${pago} p
                    ON p.${clave} = f.${clave} AND p.estado = 'REGISTRADO'
                WHERE f.${clave} = $1 GROUP BY f.${clave}
            )
            UPDATE ${tabla} f
            SET importe_ajuste_cierre = saldo.pendiente, fecha_ajuste_cierre = CURRENT_TIMESTAMP,
                motivo_ajuste_cierre = $2, usuario_ajuste_cierre = $3
            FROM saldo
            WHERE f.${clave} = $1 AND f.estado = 'REGISTRADA'
              AND f.importe_ajuste_cierre = 0 AND saldo.pendiente > 0 AND saldo.pendiente * 20 < f.${total}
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
