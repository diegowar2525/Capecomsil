
const pool = require('../config/database');
const origenes = `
WITH origenes AS (
 SELECT 'PEAJE:'||v.id_viaje clave,'PEAJE' concepto,v.fecha_inicio::date fecha,
 v.id_viaje,v.id_vehiculo,v.id_chofer,NULL::integer id_viatico_chofer,NULL::integer id_mantenimiento,
 COALESCE(sum(c.valor),0) estimado,CASE WHEN count(c.id_costo)>0 AND sum(c.valor)=0 THEN 0::numeric END real_base,NULL::integer factura_base
 FROM viaje v LEFT JOIN costo_viaje c ON c.id_viaje=v.id_viaje AND c.tipo_costo='PEAJE'
 WHERE ((v.estado='REGISTRADO' OR v.conservar_costos) AND c.id_costo IS NOT NULL)
 OR EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_viaje=v.id_viaje AND r.estado='VIGENTE')
 GROUP BY v.id_viaje
 UNION ALL
 SELECT 'VIATICO:'||vc.id_viatico_chofer,'VIATICO',vc.fecha,NULL,NULL,vc.id_chofer,vc.id_viatico_chofer,NULL,vc.total,NULL,NULL
 FROM viatico_chofer vc WHERE EXISTS(SELECT 1 FROM viaje v WHERE v.id_chofer=vc.id_chofer AND v.fecha_inicio=vc.fecha AND (v.estado='REGISTRADO' OR v.conservar_costos))
 OR EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_viatico_chofer=vc.id_viatico_chofer AND r.estado='VIGENTE')
 UNION ALL
 SELECT 'MANTENIMIENTO:'||m.id_mantenimiento,CASE WHEN m.clase='CORRECTIVO' THEN 'REPARACION' ELSE 'MANTENIMIENTO' END,
 m.fecha_inicio::date,NULL,m.id_vehiculo,NULL,NULL,m.id_mantenimiento,NULL,m.monto,m.id_factura_proveedor
 FROM mantenimiento m WHERE m.estado='REGISTRADO'
 UNION ALL
 SELECT 'REMUNERACION:'||r.id_remuneracion_chofer,'REMUNERACION',r.fecha,NULL,NULL,r.id_chofer,NULL,NULL,r.total,r.total,NULL
 FROM remuneracion_chofer r
 UNION ALL
 SELECT 'COMBUSTIBLE:'||v.id_viaje,'COMBUSTIBLE',v.fecha_inicio::date,v.id_viaje,v.id_vehiculo,v.id_chofer,
 NULL,NULL,c.valor,c.valor,NULL FROM viaje v LEFT JOIN costo_viaje c ON c.id_viaje=v.id_viaje AND c.tipo_costo='COMBUSTIBLE'
 WHERE (v.estado='REGISTRADO' OR v.conservar_costos)
), datos AS (
 SELECT o.*, (SELECT estado FROM viaje WHERE id_viaje=o.id_viaje) estado_viaje, v.placa,ch.nombre chofer,coalesce(rm.numero,leg.numero) numero_recibo,coalesce(rm.fecha::text,leg.fecha) fecha_recibo,r.id_resolucion,r.motivo,r.id_factura_proveedor,r.id_recibo_mechita,
 COALESCE(r.id_factura_proveedor,o.factura_base) factura,
 CASE WHEN r.id_resolucion IS NOT NULL THEN r.importe_real
 ELSE o.real_base END importe_real,
 COALESCE(g.importe,0) desembolsado_directo,
 COALESCE((SELECT json_agg(vj.id_viaje ORDER BY vj.id_viaje) FROM viaje vj
    WHERE ((vj.estado='REGISTRADO' OR vj.conservar_costos) AND vj.id_chofer=o.id_chofer AND vj.fecha_inicio=o.fecha)
       OR EXISTS (SELECT 1 FROM costo_resolucion_legado l WHERE l.id_resolucion=r.id_resolucion
            AND l.id_viaje_referencia=vj.id_viaje AND l.estado='REGISTRADO')),'[]') viajes
 FROM origenes o LEFT JOIN vehiculo v USING(id_vehiculo) LEFT JOIN chofer ch USING(id_chofer)
 LEFT JOIN costo_resolucion r ON r.estado='VIGENTE' AND
    ((o.concepto='PEAJE' AND r.id_viaje=o.id_viaje) OR (o.concepto='VIATICO' AND r.id_viatico_chofer=o.id_viatico_chofer))
 LEFT JOIN (
    SELECT l.id_resolucion,string_agg(DISTINCT m.numero,', ') numero,string_agg(DISTINCT m.fecha::text,', ') fecha
    FROM costo_resolucion_legado l JOIN recibo_mechita_linea h ON h.clave='LEGADO:'||l.id_legado
    JOIN recibo_mechita m USING(id_recibo_mechita) WHERE l.estado='REGISTRADO' GROUP BY l.id_resolucion
 ) leg ON leg.id_resolucion=r.id_resolucion
 LEFT JOIN mantenimiento taller ON taller.id_mantenimiento=o.id_mantenimiento
 LEFT JOIN recibo_mechita rm ON rm.id_recibo_mechita=coalesce(r.id_recibo_mechita,taller.id_recibo_mechita)
 LEFT JOIN LATERAL (
 SELECT sum(p.monto) importe FROM mantenimiento_pago p
 WHERE p.estado='REGISTRADO' AND p.id_mantenimiento=o.id_mantenimiento
 ) g ON true
), listado AS (
 SELECT d.*,f.numero_factura, f.total total_factura,
 COALESCE(f.importe_pagado_previo,0)+COALESCE(p.pagado,0) pagado_factura,
 CASE WHEN concepto='COMBUSTIBLE' AND estimado IS NULL THEN 'PENDIENTE_ESTIMACION'
      WHEN concepto='COMBUSTIBLE' THEN 'CALCULADO'
      WHEN concepto='REMUNERACION' THEN 'AUTOMATICO'
      WHEN importe_real IS NULL THEN 'PENDIENTE_RESOLVER'
      WHEN numero_recibo IS NOT NULL THEN 'RECIBO_MECHITA'
      WHEN importe_real=0 THEN 'SIN_COSTO'
      WHEN f.id_factura_proveedor IS NOT NULL AND f.total>COALESCE(f.importe_pagado_previo,0)+COALESCE(p.pagado,0)+f.importe_ajuste_cierre THEN 'PENDIENTE_PAGO'
      WHEN f.id_factura_proveedor IS NULL AND id_mantenimiento IS NOT NULL AND importe_real>desembolsado_directo THEN 'PENDIENTE_PAGO'
      ELSE 'PAGADO' END situacion
 FROM datos d LEFT JOIN factura_proveedor f ON f.id_factura_proveedor=d.factura
 LEFT JOIN LATERAL(SELECT sum(monto) pagado FROM pago_proveedor WHERE id_factura_proveedor=f.id_factura_proveedor AND estado='REGISTRADO') p ON true
)
`;
const listar = async (f, client=pool) => (await client.query(origenes+`
 SELECT *,fecha::text,
 COALESCE((SELECT estimado FROM costo_resolucion r WHERE r.id_resolucion=listado.id_resolucion),estimado) AS estimado
 FROM listado
 WHERE fecha BETWEEN $1::date AND $2::date
 AND ($3::text IS NULL OR situacion=$3)
 AND ($4::integer IS NULL OR id_vehiculo=$4 OR (id_vehiculo IS NULL AND EXISTS(
 SELECT 1 FROM viaje v WHERE (v.estado='REGISTRADO' OR v.conservar_costos) AND v.id_vehiculo=$4 AND v.id_chofer=listado.id_chofer AND v.fecha_inicio=listado.fecha)))
 AND ($5::integer IS NULL OR id_chofer=$5)
 AND ($6::text IS NULL OR concepto=$6)
 ORDER BY listado.fecha DESC,clave`,[f.desde,f.hasta,f.situacion,f.id_vehiculo,f.id_chofer,f.concepto])).rows;
const buscar = async (clave,client=pool) => (await client.query(origenes+` SELECT *,fecha::text,
 COALESCE((SELECT estimado FROM costo_resolucion r WHERE r.id_resolucion=listado.id_resolucion),estimado) AS estimado
 FROM listado WHERE clave=$1`,[clave])).rows[0];
const anteriores = async (fecha,client=pool) => (await client.query(origenes+`SELECT count(*)::int cantidad FROM listado
 WHERE fecha<$1::date AND situacion IN ('PENDIENTE_RESOLVER','PENDIENTE_PAGO')`,[fecha])).rows[0].cantidad;
const combustible = async (f,client=pool) => (await client.query(`
 WITH estimado AS (
 SELECT v.id_vehiculo,sum(c.valor) estimado,count(*) FILTER (WHERE c.valor IS NULL)::int pendientes_estimacion
 FROM viaje v LEFT JOIN costo_viaje c ON c.id_viaje=v.id_viaje AND c.tipo_costo='COMBUSTIBLE'
 WHERE (v.estado='REGISTRADO' OR v.conservar_costos) AND v.fecha_inicio BETWEEN $1::date AND $2::date AND ($4::int IS NULL OR v.id_chofer=$4) GROUP BY v.id_vehiculo
 ), real AS (
 SELECT id_vehiculo,sum(monto) adquirido FROM combustible_adquisicion WHERE estado='REGISTRADO'
 AND fecha BETWEEN $1::date AND $2::date AND $4::int IS NULL GROUP BY id_vehiculo
 )
 SELECT v.id_vehiculo,COALESCE(v.placa,'Sin vehículo asignado') placa,CASE WHEN e.id_vehiculo IS NULL THEN 0 ELSE e.estimado END estimado,
 COALESCE(r.adquirido,0) adquirido,COALESCE(e.pendientes_estimacion,0) pendientes_estimacion,
 CASE WHEN COALESCE(e.pendientes_estimacion,0)=0 THEN COALESCE(r.adquirido,0)-COALESCE(e.estimado,0) END diferencia
 FROM vehiculo v LEFT JOIN estimado e USING(id_vehiculo) FULL JOIN real r USING(id_vehiculo)
 WHERE ($3::int IS NULL OR v.id_vehiculo=$3) AND (e.id_vehiculo IS NOT NULL OR r.adquirido IS NOT NULL)
 ORDER BY v.placa`,[f.desde,f.hasta,f.id_vehiculo,f.id_chofer ?? null])).rows;
const avisosPendientes = async (client = pool) => (await client.query(origenes + `
 SELECT concepto, count(*)::int cantidad, min(fecha)::text desde, max(fecha)::text hasta
 FROM listado
 WHERE situacion = 'PENDIENTE_RESOLVER' AND fecha <= (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date
 GROUP BY concepto ORDER BY concepto`)).rows;
module.exports={listar,buscar,anteriores,combustible,avisosPendientes};

