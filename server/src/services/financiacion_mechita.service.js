const pool = require('../config/database');
const { lock } = require('../utils/transaction.lock');
const { validateDate, validateDecimal, validateOptionalText } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');
const { registrar } = require('./recibo_mechita.service');

async function vincular(client, clave, recibo, monto) {
    const resultado = await client.query(`
        INSERT INTO recibo_mechita_linea(clave,id_recibo_mechita,importe_original)
        SELECT clave,$2,monto FROM estado_recibo_mechita
        WHERE clave=$1 AND id_recibo_mechita IS NULL AND monto=$3 AND monto>0
        ON CONFLICT DO NOTHING`, [clave,recibo,monto]);
    if (!resultado.rowCount) throw createHttpError('El movimiento cambió o ya tiene recibo. Actualice el resumen.',409);
}

// La referencia excluye la salida de caja individual y conserva la deuda o el pago original.
async function financiar(client, tipo, id, fecha, data, usuario) {
    if (data.numero_cheque || data.medio === 'CHEQUE' || data.forma_pago === 'CHEQUE')
        throw createHttpError('Un cheque propio no corresponde a financiación de Mechita',400);
    if (tipo === 'FLETE') {
        const disponible = await client.query(`
            SELECT FROM pago_proveedor p JOIN factura_proveedor f USING(id_factura_proveedor)
            JOIN proveedor pr USING(id_proveedor)
            WHERE p.id_pago_proveedor=$1 AND upper(btrim(pr.nombre))<>'MECHITA'
            AND f.periodo_sueldos IS NULL
            AND NOT EXISTS (SELECT FROM mantenimiento m WHERE m.id_factura_proveedor=f.id_factura_proveedor)
            AND NOT EXISTS (SELECT FROM abastecimiento_factura a WHERE a.id_factura_proveedor=f.id_factura_proveedor)
            AND NOT EXISTS (SELECT FROM costo_resolucion r WHERE r.id_factura_proveedor=f.id_factura_proveedor)
            AND NOT EXISTS (SELECT FROM gasto_documento_origen g WHERE g.id_factura_proveedor=f.id_factura_proveedor)
            AND NOT EXISTS (SELECT FROM consumo_mechita c WHERE c.id_factura_proveedor=f.id_factura_proveedor)
            AND NOT EXISTS (SELECT FROM prestamo_mechita m WHERE m.id_factura_proveedor=f.id_factura_proveedor)
            AND NOT EXISTS (SELECT FROM detalle_factura_proveedor d WHERE d.id_factura_proveedor=f.id_factura_proveedor AND d.tipo_concepto='PRODUCTO')`,[id]);
        if (!disponible.rowCount) throw createHttpError('La factura no corresponde a un flete independiente',409);
    } else if (tipo !== 'PRESTAMO' || data.tipo !== 'OTORGADO') {
        throw createHttpError('Solo se financian préstamos otorgados',400);
    }
    const recibo = await registrar(client,data.numero_recibo,fecha,usuario,{});
    const clave = tipo + ':' + id;
    await client.query(`INSERT INTO conciliacion_mechita_origen(referencia,id_pago_proveedor,id_prestamo)
        VALUES($1,$2,$3)`,[clave,tipo==='FLETE'?id:null,tipo==='PRESTAMO'?id:null]);
    await vincular(client,clave,recibo,data.monto);
}

async function documentar(data, usuario) {
    const fecha = validateDate(data?.fecha);
    const monto = validateDecimal(data.monto,'importe',12,2);
    if (Number(monto)<=0) throw createHttpError('Indique un importe positivo',400);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await lock(client);
        const recibo = await registrar(client,data.numero,fecha,usuario,data);
        let clave = data.clave;
        if (data.tipo === 'ANTICIPO') {
            const nombre = validateOptionalText(data.beneficiario,'beneficiario',150);
            if (!nombre) throw createHttpError('Indique el beneficiario',400);
            const {rows:[anticipo]} = await client.query(`
                INSERT INTO movimiento_financiero_historico(fecha,concepto,beneficiario,monto,numero_comprobante)
                VALUES($1,'ANTICIPO_SUELDO',$2,$3,$4) RETURNING id_movimiento_financiero_historico`,
                [fecha,nombre,monto,data.numero.trim()]);
            clave = 'ANTICIPO:' + anticipo.id_movimiento_financiero_historico;
        } else if (data.tipo !== 'RESPALDO' || typeof clave !== 'string' || !/^(EXTRA|GASTO|DIESEL|LEGADO|TALLER:(DIRECTO|PROVEEDOR)):[1-9]\d*$/.test(clave)) {
            throw createHttpError('Seleccione un movimiento pendiente de respaldo',400);
        }
        await vincular(client,clave,recibo,monto);
        await client.query('COMMIT');
        return { id_recibo_mechita:recibo };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally { client.release(); }
}

module.exports = { financiar, documentar };
