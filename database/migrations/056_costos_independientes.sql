-- Ejecutar completa dentro de una transacción, con escritores detenidos.
SELECT pg_advisory_xact_lock(72631,1);
LOCK TABLE gasto, costo_resolucion, abastecimiento_combustible, mantenimiento, pago_proveedor IN ACCESS EXCLUSIVE MODE;

-- Archivo de auditoría, no fuente contable. Conserva incluso filas anuladas.
CREATE TABLE migracion_056_gasto (
 id_gasto integer PRIMARY KEY, original jsonb NOT NULL,
 destino text, id_destino integer, migrado_en timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO migracion_056_gasto SELECT id_gasto,to_jsonb(g),NULL,NULL,clock_timestamp() FROM gasto g;

DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM costo_resolucion r JOIN gasto g USING(id_gasto)
   WHERE r.importe_real<>g.monto OR (r.estado='VIGENTE')<>(g.estado='REGISTRADO')
   OR r.id_viaje IS DISTINCT FROM g.id_viaje OR r.id_viatico_chofer IS DISTINCT FROM g.id_viatico_chofer) THEN
   RAISE EXCEPTION '056: resolución y gasto no concilian';
 END IF;
 IF EXISTS(SELECT 1 FROM gasto g JOIN pago_proveedor p USING(id_pago_proveedor)
   JOIN mantenimiento m ON m.id_mantenimiento=g.id_mantenimiento
   WHERE g.monto<>p.monto OR g.fecha<>p.fecha_pago OR g.estado<>p.estado
   OR m.id_factura_proveedor IS DISTINCT FROM p.id_factura_proveedor) THEN
   RAISE EXCEPTION '056: reflejo de pago de mantenimiento no concilia';
 END IF;
 IF EXISTS(SELECT 1 FROM gasto WHERE (origen='PEAJE' AND id_viaje IS NULL)
   OR (origen='VIATICO' AND id_viatico_chofer IS NULL)) THEN
   RAISE EXCEPTION '056: hay peajes/viáticos sin origen; conciliar antes de migrar';
 END IF;
 IF EXISTS(SELECT 1 FROM abastecimiento_combustible a JOIN gasto g USING(id_gasto)
   WHERE g.origen<>'COMBUSTIBLE' OR a.id_vehiculo IS DISTINCT FROM g.id_vehiculo)
 OR EXISTS(SELECT 1 FROM gasto g JOIN costo_resolucion r USING(id_gasto)
   WHERE g.origen NOT IN ('PEAJE','VIATICO')) THEN
   RAISE EXCEPTION '056: relaciones de gasto incompatibles';
 END IF;
END $$;

DROP TRIGGER pago_mantenimiento_reflejo ON pago_proveedor;
DROP FUNCTION reflejar_pago_mantenimiento();
DROP TRIGGER mantenimiento_pagos_iniciales ON mantenimiento;
DROP FUNCTION importar_pagos_mantenimiento();
DROP TRIGGER gasto_mantenimiento_guard ON gasto;
DROP FUNCTION proteger_pago_mantenimiento();

CREATE TABLE pago_mantenimiento_directo (
 id_pago_mantenimiento integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_mantenimiento integer NOT NULL REFERENCES mantenimiento,
 fecha date NOT NULL, monto numeric(14,2) NOT NULL CHECK(monto>0 AND monto<>'NaN'),
 numero_comprobante varchar(100), descripcion text, observacion text,
 estado text NOT NULL DEFAULT 'REGISTRADO' CHECK(estado IN ('REGISTRADO','ANULADO')),
 fecha_anulacion timestamp, motivo_anulacion text,
 CHECK((estado='REGISTRADO' AND fecha_anulacion IS NULL AND motivo_anulacion IS NULL)
 OR (estado='ANULADO' AND fecha_anulacion IS NOT NULL AND NULLIF(btrim(motivo_anulacion),'') IS NOT NULL))
);
CREATE INDEX pago_directo_mantenimiento ON pago_mantenimiento_directo(id_mantenimiento);
DO $$ DECLARE g record; nuevo integer; BEGIN
 FOR g IN SELECT * FROM gasto WHERE origen='MANTENIMIENTO' LOOP
  IF g.id_pago_proveedor IS NOT NULL THEN
   UPDATE migracion_056_gasto SET destino='pago_proveedor',id_destino=g.id_pago_proveedor WHERE id_gasto=g.id_gasto;
  ELSE
   INSERT INTO pago_mantenimiento_directo(id_mantenimiento,fecha,monto,numero_comprobante,descripcion,observacion,estado,fecha_anulacion,motivo_anulacion)
   VALUES(g.id_mantenimiento,g.fecha,g.monto,g.numero_comprobante,g.descripcion,g.observacion,g.estado,g.fecha_anulacion,g.motivo_anulacion)
   RETURNING id_pago_mantenimiento INTO nuevo;
   UPDATE migracion_056_gasto SET destino='pago_mantenimiento_directo',id_destino=nuevo WHERE id_gasto=g.id_gasto;
  END IF;
 END LOOP;
END $$;

ALTER TABLE abastecimiento_combustible
 ADD COLUMN monto numeric(14,2), ADD COLUMN id_proveedor integer REFERENCES proveedor,
 ADD COLUMN numero_comprobante varchar(100), ADD COLUMN estado text,
 ADD COLUMN fecha_anulacion timestamp, ADD COLUMN motivo_anulacion text,
 ADD COLUMN descripcion text, ADD COLUMN observacion_economica text,
 ADD COLUMN pago_directo_historico boolean NOT NULL DEFAULT false;
UPDATE abastecimiento_combustible a SET monto=g.monto,id_proveedor=g.id_proveedor,
 numero_comprobante=g.numero_comprobante,estado=g.estado,fecha_anulacion=g.fecha_anulacion,
 motivo_anulacion=g.motivo_anulacion,descripcion=g.descripcion,observacion_economica=g.observacion,
 pago_directo_historico=NOT EXISTS(SELECT 1 FROM abastecimiento_factura af WHERE af.id_abastecimiento_combustible=a.id_abastecimiento_combustible)
 FROM gasto g WHERE g.id_gasto=a.id_gasto;
ALTER TABLE abastecimiento_combustible ALTER COLUMN monto SET NOT NULL,
 ALTER COLUMN estado SET NOT NULL, ALTER COLUMN estado SET DEFAULT 'REGISTRADO',
 ADD CHECK(monto>0 AND monto<>'NaN'), ADD CHECK(estado IN ('REGISTRADO','ANULADO')),
 ADD CHECK((estado='REGISTRADO' AND fecha_anulacion IS NULL AND motivo_anulacion IS NULL)
 OR (estado='ANULADO' AND fecha_anulacion IS NOT NULL AND NULLIF(btrim(motivo_anulacion),'') IS NOT NULL));
UPDATE migracion_056_gasto h SET destino='abastecimiento_combustible',id_destino=a.id_abastecimiento_combustible
 FROM abastecimiento_combustible a WHERE a.id_gasto=h.id_gasto;

CREATE TABLE combustible_desembolso_historico (
 id_combustible_historico integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 origen text NOT NULL UNIQUE CHECK(btrim(origen)<>''), fecha date NOT NULL,
 monto numeric(14,2) NOT NULL CHECK(monto>0 AND monto<>'NaN'),
 id_vehiculo integer REFERENCES vehiculo, id_proveedor integer REFERENCES proveedor,
 numero_comprobante text, descripcion text, observacion text,
 estado text NOT NULL DEFAULT 'REGISTRADO' CHECK(estado IN ('REGISTRADO','ANULADO')),
 fecha_anulacion timestamp,motivo_anulacion text,
 CHECK((estado='REGISTRADO' AND fecha_anulacion IS NULL AND motivo_anulacion IS NULL)
 OR (estado='ANULADO' AND fecha_anulacion IS NOT NULL AND NULLIF(btrim(motivo_anulacion),'') IS NOT NULL))
);
INSERT INTO combustible_desembolso_historico(origen,fecha,monto,id_vehiculo,id_proveedor,numero_comprobante,descripcion,observacion,estado,fecha_anulacion,motivo_anulacion)
 SELECT 'gasto:'||g.id_gasto,g.fecha,g.monto,g.id_vehiculo,g.id_proveedor,g.numero_comprobante,g.descripcion,g.observacion,g.estado,g.fecha_anulacion,g.motivo_anulacion
 FROM gasto g WHERE g.origen='COMBUSTIBLE' AND NOT EXISTS(SELECT 1 FROM abastecimiento_combustible a WHERE a.id_gasto=g.id_gasto);
UPDATE migracion_056_gasto h SET destino='combustible_desembolso_historico',id_destino=c.id_combustible_historico
 FROM combustible_desembolso_historico c WHERE c.origen='gasto:'||h.id_gasto;

-- El CHECK antiguo tiene nombre generado: localizarlo por su columna dependiente.
DO $$ DECLARE c record; BEGIN
 FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='costo_resolucion'::regclass AND contype='c'
 AND pg_get_constraintdef(oid) LIKE '%id_gasto%' LOOP
 EXECUTE format('ALTER TABLE costo_resolucion DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE costo_resolucion ADD COLUMN historico boolean NOT NULL DEFAULT false,
 ADD COLUMN fecha_anulacion timestamp, ADD COLUMN motivo_anulacion text;
ALTER TABLE costo_resolucion ALTER COLUMN estimado DROP NOT NULL;
ALTER TABLE costo_resolucion ADD CONSTRAINT resolucion_importe_documento CHECK(
 (importe_real=0 AND id_factura_proveedor IS NULL AND NULLIF(btrim(motivo),'') IS NOT NULL)
 OR (importe_real>0 AND (id_factura_proveedor IS NOT NULL OR historico)));
ALTER TABLE costo_resolucion ADD CHECK(historico OR estimado IS NOT NULL);
CREATE TABLE costo_resolucion_legado (
 id_legado integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_resolucion integer NOT NULL REFERENCES costo_resolucion,
 origen text NOT NULL UNIQUE, fecha date NOT NULL,
 monto numeric(14,2) NOT NULL CHECK(monto>0 AND monto<>'NaN'),
 id_vehiculo integer REFERENCES vehiculo,id_proveedor integer REFERENCES proveedor,
 numero_comprobante text,descripcion text,observacion text,
 estado text NOT NULL CHECK(estado IN ('REGISTRADO','ANULADO')),
 fecha_anulacion timestamp,motivo_anulacion text
);
UPDATE migracion_056_gasto h SET destino='costo_resolucion',id_destino=r.id_resolucion
 FROM costo_resolucion r WHERE r.id_gasto=h.id_gasto;
UPDATE costo_resolucion r SET fecha_anulacion=g.fecha_anulacion,motivo_anulacion=g.motivo_anulacion
 FROM gasto g WHERE r.id_gasto=g.id_gasto AND r.estado='ANULADA';
DO $$ DECLARE g record; rid integer; estimacion numeric; BEGIN
 FOR g IN SELECT src.* FROM gasto src WHERE origen IN ('PEAJE','VIATICO')
 AND NOT EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_gasto=src.id_gasto) ORDER BY src.id_gasto LOOP
  rid:=NULL;
  IF g.estado='REGISTRADO' THEN
   SELECT id_resolucion INTO rid FROM costo_resolucion
   WHERE estado='VIGENTE' AND (id_viaje=g.id_viaje OR id_viatico_chofer=g.id_viatico_chofer);
   IF rid IS NOT NULL AND NOT EXISTS(SELECT 1 FROM costo_resolucion WHERE id_resolucion=rid AND historico AND id_factura_proveedor IS NULL) THEN
    RAISE EXCEPTION '056: gasto % compite con resolución vigente; conciliar',g.id_gasto;
   END IF;
  END IF;
  IF rid IS NULL THEN
   IF g.origen='PEAJE' THEN SELECT sum(valor) INTO estimacion FROM costo_viaje WHERE id_viaje=g.id_viaje AND tipo_costo='PEAJE';
   ELSE SELECT total INTO estimacion FROM viatico_chofer WHERE id_viatico_chofer=g.id_viatico_chofer; END IF;
   INSERT INTO costo_resolucion(id_viaje,id_viatico_chofer,estimado,importe_real,historico,estado,motivo,fecha_anulacion,motivo_anulacion)
   VALUES(g.id_viaje,g.id_viatico_chofer,estimacion,g.monto,true,CASE WHEN g.estado='REGISTRADO' THEN 'VIGENTE' ELSE 'ANULADA' END,
    'Migración de desembolsos históricos; fecha de registro original no disponible',g.fecha_anulacion,g.motivo_anulacion) RETURNING id_resolucion INTO rid;
  ELSE UPDATE costo_resolucion SET importe_real=importe_real+g.monto WHERE id_resolucion=rid;
  END IF;
  INSERT INTO costo_resolucion_legado(id_resolucion,origen,fecha,monto,id_vehiculo,id_proveedor,numero_comprobante,descripcion,observacion,estado,fecha_anulacion,motivo_anulacion)
  VALUES(rid,'gasto:'||g.id_gasto,g.fecha,g.monto,g.id_vehiculo,g.id_proveedor,g.numero_comprobante,g.descripcion,g.observacion,g.estado,g.fecha_anulacion,g.motivo_anulacion);
  UPDATE migracion_056_gasto SET destino='costo_resolucion',id_destino=rid WHERE id_gasto=g.id_gasto;
 END LOOP;
END $$;
UPDATE migracion_056_gasto SET destino='gasto',id_destino=id_gasto WHERE original->>'origen'='OPERATIVO';
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM migracion_056_gasto WHERE destino IS NULL OR id_destino IS NULL) THEN
 RAISE EXCEPTION '056: filas sin destino; no se retiran datos'; END IF;
END $$;

-- La consulta unificada de pagos no materializa reflejos.
CREATE VIEW mantenimiento_pago AS
 SELECT 'DIRECTO:'||p.id_pago_mantenimiento clave,p.id_pago_mantenimiento,NULL::integer id_pago_proveedor,
 p.id_mantenimiento,p.fecha,p.monto,p.numero_comprobante,p.estado,p.fecha_anulacion,p.motivo_anulacion
 FROM pago_mantenimiento_directo p
 UNION ALL
 SELECT 'PROVEEDOR:'||p.id_pago_proveedor,NULL,p.id_pago_proveedor,m.id_mantenimiento,p.fecha_pago,p.monto,
 p.numero_comprobante,p.estado,p.fecha_anulacion,p.motivo_anulacion
 FROM mantenimiento m JOIN pago_proveedor p USING(id_factura_proveedor);

CREATE FUNCTION proteger_pago_directo_mantenimiento() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m mantenimiento%ROWTYPE; pagado numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 SELECT * INTO m FROM mantenimiento WHERE id_mantenimiento=NEW.id_mantenimiento FOR UPDATE;
 IF TG_OP='UPDATE' AND ((to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) IS DISTINCT FROM
 (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) OR OLD.estado='ANULADO') THEN
 RAISE EXCEPTION 'Un pago conserva su historial' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_historial'; END IF;
 IF NEW.estado='REGISTRADO' THEN
  IF m.estado<>'REGISTRADO' OR m.id_factura_proveedor IS NOT NULL OR NEW.fecha<m.fecha_inicio::date THEN
   RAISE EXCEPTION 'Pago directo incompatible con el mantenimiento' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_via'; END IF;
  SELECT COALESCE(sum(monto),0) INTO pagado FROM pago_mantenimiento_directo WHERE id_mantenimiento=m.id_mantenimiento
   AND estado='REGISTRADO' AND id_pago_mantenimiento<>NEW.id_pago_mantenimiento;
  IF pagado+NEW.monto>m.monto THEN RAISE EXCEPTION 'El pago supera el saldo' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_saldo'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER pago_directo_guard BEFORE INSERT OR UPDATE ON pago_mantenimiento_directo FOR EACH ROW EXECUTE FUNCTION proteger_pago_directo_mantenimiento();

CREATE OR REPLACE FUNCTION anular_resoluciones_factura() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.estado='ANULADA' AND OLD.estado<>'ANULADA' THEN
  IF EXISTS(SELECT 1 FROM abastecimiento_factura af JOIN abastecimiento_combustible a USING(id_abastecimiento_combustible)
   WHERE af.id_factura_proveedor=NEW.id_factura_proveedor AND a.estado='REGISTRADO') THEN
   RAISE EXCEPTION 'Anule primero el abastecimiento asociado' USING ERRCODE='23514'; END IF;
  UPDATE costo_resolucion SET estado='ANULADA',fecha_anulacion=CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil',
   motivo_anulacion=NEW.motivo_anulacion WHERE id_factura_proveedor=NEW.id_factura_proveedor AND estado='VIGENTE';
 END IF;
 RETURN NEW;
END $$;

-- Sustituye solo la consulta de pagos de la función existente, conservando sus demás controles.
DO $$ DECLARE definicion text; BEGIN
 SELECT pg_get_functiondef('proteger_factura_mantenimiento()'::regprocedure) INTO definicion;
 IF position('FROM gasto WHERE id_mantenimiento' IN definicion)=0 THEN RAISE EXCEPTION '056: función de mantenimiento desconocida'; END IF;
 EXECUTE replace(definicion,'FROM gasto WHERE id_mantenimiento','FROM mantenimiento_pago WHERE id_mantenimiento');
END $$;
CREATE OR REPLACE VIEW combustible_movimiento AS
 SELECT c.id_vehiculo,c.fecha_inicio fecha,'APERTURA'::text tipo,c.id_vehiculo referencia,
 c.saldo_inicial::numeric galones,'Saldo inicial'::text descripcion FROM combustible_control c
 UNION ALL
 SELECT a.id_vehiculo,a.fecha_hora::date,'ABASTECIMIENTO',a.id_abastecimiento_combustible,
 a.galones,'Factura '||COALESCE(a.numero_comprobante,'—') FROM abastecimiento_combustible a
 JOIN combustible_control c ON c.id_vehiculo=a.id_vehiculo WHERE a.estado='REGISTRADO' AND a.fecha_hora>=c.fecha_inicio
 UNION ALL
 SELECT v.id_vehiculo,v.fecha_inicio::date,'CONSUMO ESTIMADO',v.id_viaje,-cv.galones_estimados,'Viaje '||v.id_viaje
 FROM viaje v JOIN costo_viaje cv USING(id_viaje) JOIN combustible_control c ON c.id_vehiculo=v.id_vehiculo
 WHERE v.estado='REGISTRADO' AND cv.tipo_costo='COMBUSTIBLE' AND v.fecha_inicio>=c.fecha_inicio
 UNION ALL SELECT a.id_vehiculo,a.fecha,'AJUSTE',a.id_ajuste,a.diferencia,a.motivo FROM combustible_ajuste a;

ALTER TABLE costo_resolucion DROP COLUMN id_gasto;
ALTER TABLE abastecimiento_combustible DROP COLUMN id_gasto;
DROP VIEW gasto_clasificado;
DELETE FROM gasto WHERE origen<>'OPERATIVO';
ALTER TABLE gasto DROP COLUMN origen,DROP COLUMN id_viaje,DROP COLUMN id_viatico_chofer,
 DROP COLUMN id_mantenimiento,DROP COLUMN id_pago_proveedor;

-- Proyecciones de lectura, no tablas duplicadas. Fechas económicas explícitas.
CREATE VIEW combustible_adquisicion AS
 SELECT id_vehiculo,fecha_hora fecha,monto,estado FROM abastecimiento_combustible
 UNION ALL SELECT id_vehiculo,fecha,monto,estado FROM combustible_desembolso_historico;
CREATE VIEW desembolso_directo AS
 SELECT 'ADICIONAL'::text concepto,fecha,monto,id_vehiculo FROM gasto WHERE estado='REGISTRADO'
 UNION ALL SELECT 'MANTENIMIENTO',p.fecha,p.monto,m.id_vehiculo FROM pago_mantenimiento_directo p JOIN mantenimiento m USING(id_mantenimiento) WHERE p.estado='REGISTRADO'
 UNION ALL SELECT 'COMBUSTIBLE',fecha,monto,id_vehiculo FROM combustible_desembolso_historico WHERE estado='REGISTRADO'
 UNION ALL SELECT 'COMBUSTIBLE',a.fecha_hora,a.monto,a.id_vehiculo FROM abastecimiento_combustible a
 WHERE a.estado='REGISTRADO' AND a.pago_directo_historico AND NOT EXISTS(SELECT 1 FROM abastecimiento_factura af WHERE af.id_abastecimiento_combustible=a.id_abastecimiento_combustible)
 UNION ALL SELECT CASE WHEN r.id_viaje IS NULL THEN 'VIATICO' ELSE 'PEAJE' END,l.fecha,l.monto,l.id_vehiculo
 FROM costo_resolucion_legado l JOIN costo_resolucion r USING(id_resolucion)
 WHERE l.estado='REGISTRADO' AND r.estado='VIGENTE' AND r.id_factura_proveedor IS NULL;

CREATE VIEW costo_real_operativo AS
 SELECT CASE WHEN r.id_viaje IS NULL THEN 'VIATICO' ELSE 'PEAJE' END tipo,
 COALESCE(v.fecha_inicio,vc.fecha) fecha,r.importe_real monto,v.id_vehiculo,r.id_viaje,r.id_viatico_chofer
 FROM costo_resolucion r LEFT JOIN viaje v USING(id_viaje) LEFT JOIN viatico_chofer vc USING(id_viatico_chofer)
 WHERE r.estado='VIGENTE'
 UNION ALL SELECT 'MANTENIMIENTO',fecha_inicio::date,monto,id_vehiculo,NULL,NULL FROM mantenimiento WHERE estado='REGISTRADO'
 UNION ALL SELECT 'COMBUSTIBLE',fecha,monto,id_vehiculo,NULL,NULL FROM combustible_adquisicion WHERE estado='REGISTRADO'
 UNION ALL SELECT 'OPERATIVO',fecha,monto,id_vehiculo,NULL,NULL FROM gasto WHERE estado='REGISTRADO';

CREATE FUNCTION validar_pago_forma_historica() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.forma_pago='NO_DOCUMENTADA' AND NOT EXISTS(SELECT 1 FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor AND historico) THEN
  RAISE EXCEPTION 'La forma no documentada solo se admite en pagos históricos' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER pago_forma_historica BEFORE INSERT OR UPDATE ON pago_proveedor FOR EACH ROW EXECUTE FUNCTION validar_pago_forma_historica();
