const pool=require('../config/database');
const select=`SELECT g.*,rm.numero numero_recibo,v.placa,p.nombre nombre_proveedor,c.nombre nombre_categoria_gasto,'Gastos adicionales' nombre_tipo_gasto,
 to_char(g.fecha,'YYYY-MM-DD') fecha,to_char(g.fecha_anulacion,'YYYY-MM-DD"T"HH24:MI:SS') fecha_anulacion
 FROM gasto g LEFT JOIN vehiculo v USING(id_vehiculo) LEFT JOIN proveedor p USING(id_proveedor)
 LEFT JOIN categoria_gasto c USING(id_categoria_gasto)
 LEFT JOIN recibo_mechita_linea rl ON rl.clave='GASTO:'||g.id_gasto
 LEFT JOIN recibo_mechita rm ON rm.id_recibo_mechita=coalesce(g.id_recibo_mechita,rl.id_recibo_mechita)`;
const findAll=async(f,client=pool)=>(await client.query(select+`
 WHERE ($1::int IS NULL OR g.id_vehiculo=$1) AND ($2::int IS NULL OR g.id_proveedor=$2)
 AND ($3::date IS NULL OR g.fecha >= $3) AND ($4::date IS NULL OR g.fecha <= $4)
 AND ($5::text IS NULL OR g.estado=$5) ORDER BY g.fecha DESC,g.id_gasto DESC LIMIT $6 OFFSET $7`,
 [f.id_vehiculo,f.id_proveedor,f.fecha_desde,f.fecha_hasta,f.estado,f.limit,f.offset])).rows;
const findById=async(id,client=pool)=>(await client.query(select+' WHERE g.id_gasto=$1',[id])).rows[0]??null;
const create=async(client,d)=>(await client.query(`INSERT INTO gasto(id_vehiculo,id_proveedor,fecha,monto,descripcion,numero_comprobante,observacion,id_categoria_gasto,pagado_por)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id_gasto`,[d.id_vehiculo,d.id_proveedor,d.fecha,d.monto,d.descripcion,d.numero_comprobante,d.observacion,d.id_categoria_gasto,d.pagado_por])).rows[0];
const anular=async(client,id,motivo)=>(await client.query(`UPDATE gasto SET estado='ANULADO',
 fecha_anulacion=CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil',motivo_anulacion=$2
 WHERE id_gasto=$1 AND estado='REGISTRADO' RETURNING id_gasto`,[id,motivo])).rows[0];
module.exports={findAll,findById,create,anular};
