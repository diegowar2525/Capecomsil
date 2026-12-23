const pool=require('../config/database');
const findByMantenimiento=async(id,client=pool)=>(await client.query(`SELECT *,fecha::text FROM mantenimiento_pago WHERE id_mantenimiento=$1 ORDER BY mantenimiento_pago.fecha DESC,clave`,[id])).rows;
const resumen=async(id,client=pool)=>(await client.query(`SELECT
 (COALESCE(f.importe_pagado_previo,0)+COALESCE(p.total,0))::text total_pagado,
 (CASE WHEN m.id_recibo_mechita IS NOT NULL THEN 0::numeric(14,2)
 ELSE m.monto-COALESCE(f.importe_pagado_previo,0)-COALESCE(p.total,0)-COALESCE(f.importe_ajuste_cierre,0) END)::text saldo_pendiente,
 (SELECT string_agg(DISTINCT numero,', ') FROM detalle_recibo_mechita
    WHERE concepto='MANTENIMIENTO' AND origen=m.id_mantenimiento) numero_recibo
 FROM mantenimiento m LEFT JOIN factura_proveedor f USING(id_factura_proveedor)
 LEFT JOIN LATERAL(SELECT sum(monto) total FROM mantenimiento_pago WHERE id_mantenimiento=m.id_mantenimiento AND estado='REGISTRADO') p ON true
 WHERE m.id_mantenimiento=$1`,[id])).rows[0];
const create=async(client,d)=>(await client.query(`INSERT INTO pago_mantenimiento_directo(id_mantenimiento,fecha,monto,numero_comprobante,descripcion,observacion)
 VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,[d.id_mantenimiento,d.fecha,d.monto,d.numero_comprobante,d.descripcion,d.observacion])).rows[0];
const anular=async(client,id,motivo)=>(await client.query(`UPDATE pago_mantenimiento_directo SET estado='ANULADO',
 fecha_anulacion=CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil',motivo_anulacion=$2
 WHERE id_pago_mantenimiento=$1 AND estado='REGISTRADO' RETURNING *`,[id,motivo])).rows[0];
module.exports={findByMantenimiento,resumen,create,anular};
