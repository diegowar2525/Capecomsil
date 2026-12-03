exec(open('refactor_costos.py',encoding='utf-8').read().split("schema=read")[0])
view='''
CREATE VIEW costo_real_operativo AS
 SELECT CASE WHEN r.id_viaje IS NULL THEN 'VIATICO' ELSE 'PEAJE' END tipo,
 COALESCE(v.fecha_inicio,vc.fecha) fecha,r.importe_real monto,v.id_vehiculo,r.id_viaje,r.id_viatico_chofer
 FROM costo_resolucion r LEFT JOIN viaje v USING(id_viaje) LEFT JOIN viatico_chofer vc USING(id_viatico_chofer)
 WHERE r.estado='VIGENTE'
 UNION ALL SELECT 'MANTENIMIENTO',fecha_inicio::date,monto,id_vehiculo,NULL,NULL FROM mantenimiento WHERE estado='REGISTRADO'
 UNION ALL SELECT 'COMBUSTIBLE',fecha,monto,id_vehiculo,NULL,NULL FROM combustible_adquisicion WHERE estado='REGISTRADO'
 UNION ALL SELECT 'OPERATIVO',fecha,monto,id_vehiculo,NULL,NULL FROM gasto WHERE estado='REGISTRADO';
'''
for p in ['database/schema.sql','database/migrations/056_costos_independientes.sql']:write(p,read(p)+view)
p='server/src/models/resumen.model.js';s=read(p).replace('SELECT * FROM gasto_clasificado','SELECT *,tipo origen FROM costo_real_operativo').replace("WHERE estado='REGISTRADO' AND fecha BETWEEN $1::date AND $2::date\n        ), conceptos", "WHERE fecha BETWEEN $1::date AND $2::date\n        ), conceptos").replace('Viáticos desembolsados','Viáticos resueltos').replace('Combustible registrado','Combustible adquirido')
start=s.index('                (SELECT COALESCE(SUM(monto),0) FROM gastos g');end=s.index(' gastos_pagados,',start)
s=s[:start]+"                (SELECT COALESCE(SUM(monto),0) FROM desembolso_directo WHERE fecha BETWEEN $1::date AND $2::date)"+s[end:];write(p,s)
p='server/src/models/informe.model.js';s=read(p)
s=s.replace('COALESCE(r.importe_real,g.peaje)','r.importe_real').replace('COALESCE(g.total,0)::text AS gastos_directos_registrados','COALESCE(r.importe_real,0)::text AS gastos_directos_registrados')
start=s.index('    LEFT JOIN LATERAL (SELECT sum(monto) total,');end=s.index('    LEFT JOIN costo_resolucion r',start);s=s[:start]+s[end:]
s=s.replace("SELECT * FROM gasto_clasificado WHERE estado='REGISTRADO' AND fecha",'SELECT *,tipo tipo_gasto FROM costo_real_operativo WHERE fecha')
s=s.replace('COALESCE(r.importe_real,g.total)','r.importe_real').replace('COALESCE(g.cantidad, 0)','CASE WHEN r.id_resolucion IS NULL THEN 0 ELSE 1 END').replace('g.total IS NULL AND r.id_resolucion IS NULL','r.id_resolucion IS NULL')
start=s.index('            LEFT JOIN LATERAL (',s.index('const viaticos'));end=s.index('        WHERE\n            vc.fecha',start);s=s[:start]+s[end:]
s=s.replace('a.*,\n                    g.monto','a.*').replace('                    JOIN gasto g USING (id_gasto)\n','').replace("g.estado = 'REGISTRADO'","a.estado = 'REGISTRADO'")
write(p,s)

# Semillas explícitas en las entidades especializadas, sin pasar por gasto.
p='database/seed.sql';s=read(p)
helper='''CREATE FUNCTION pg_temp.seed_resolucion(viaje integer,viatico integer,dia date,importe numeric,vehiculo integer,comprobante text,anulado boolean DEFAULT false) RETURNS void LANGUAGE plpgsql AS $$
DECLARE rid integer; estimacion numeric;
BEGIN
 IF viaje IS NOT NULL THEN SELECT sum(valor) INTO estimacion FROM costo_viaje WHERE id_viaje=viaje AND tipo_costo='PEAJE';
 ELSE SELECT total INTO estimacion FROM viatico_chofer WHERE id_viatico_chofer=viatico; END IF;
 INSERT INTO costo_resolucion(id_viaje,id_viatico_chofer,estimado,importe_real,historico,estado)
 VALUES(viaje,viatico,estimacion,importe,true,CASE WHEN anulado THEN 'ANULADA' ELSE 'VIGENTE' END) RETURNING id_resolucion INTO rid;
 INSERT INTO costo_resolucion_legado(id_resolucion,origen,fecha,monto,id_vehiculo,numero_comprobante,estado,fecha_anulacion,motivo_anulacion)
 VALUES(rid,comprobante,dia,importe,vehiculo,comprobante,CASE WHEN anulado THEN 'ANULADO' ELSE 'REGISTRADO' END,
 CASE WHEN anulado THEN dia::timestamp END,CASE WHEN anulado THEN 'SEED: comprobante duplicado' END);
END $$;
'''
s=helper+s
start=s.index('            INSERT INTO gasto(fecha,origen,monto,id_viatico_chofer');end=s.index('\n        END IF;',start)
s=s[:start]+"            PERFORM pg_temp.seed_resolucion(NULL,diario_id,r.fecha,14,NULL,'SEED-COMIDA-001');"+s[end:]
start=s.index('    INSERT INTO gasto(fecha,origen,monto,id_vehiculo,id_viaje');end=s.index('    -- Dos tanques',start)
s=s[:start]+'''    PERFORM pg_temp.seed_resolucion(viajes_ids[1],NULL,'2026-10-05',3,vehiculo_id,'SEED-PEAJE-001');
    PERFORM pg_temp.seed_resolucion(viajes_ids[3],NULL,'2026-10-06',5,vehiculo_id,'SEED-PEAJE-002');
    PERFORM pg_temp.seed_resolucion(viajes_ids[4],NULL,'2026-10-07',4,vehiculo_id,'SEED-PEAJE-003');
    PERFORM pg_temp.seed_resolucion(viajes_ids[1],NULL,'2026-10-05',99,vehiculo_id,'SEED-ANULADO-001',true);
    INSERT INTO gasto(fecha,monto,descripcion,numero_comprobante)
    VALUES('2026-10-06',25,'SEED: compra de mouse para oficina','SEED-GENERAL-001');

'''+s[end:]
start=s.index('        INSERT INTO gasto(fecha,origen,monto,id_vehiculo,descripcion');end=s.index('\n    END LOOP;',start)
s=s[:start]+'''        INSERT INTO abastecimiento_combustible(id_vehiculo,monto,numero_comprobante,fecha_hora,kilometraje_odometro,galones,tanque_lleno,observacion)
        VALUES(vehiculo_id,r.total,r.comprobante,r.fecha,r.odometro,r.galones,r.lleno,'SEED: lectura ficticia para informes');'''+s[end:]
s=s.replace('a.id_abastecimiento_combustible,g.id_gasto,g.fecha,g.monto,g.numero_comprobante','a.id_abastecimiento_combustible,a.fecha_hora fecha,a.monto,a.numero_comprobante').replace("FROM abastecimiento_combustible a JOIN gasto g USING(id_gasto) WHERE g.estado='REGISTRADO'","FROM abastecimiento_combustible a WHERE a.estado='REGISTRADO'")
s=s.replace('UPDATE gasto SET id_proveedor=proveedor_id WHERE id_gasto=r.id_gasto;','UPDATE abastecimiento_combustible SET id_proveedor=proveedor_id WHERE id_abastecimiento_combustible=r.id_abastecimiento_combustible;')
s=s.replace('conservados en el gasto asociado','conservados en el abastecimiento').replace('    gasto_id INTEGER;\n','')
write(p,s)
