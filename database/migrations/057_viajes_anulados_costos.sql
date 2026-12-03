-- Migración 057: anulación operativa independiente de los costos incurridos.
ALTER TABLE viaje ADD COLUMN conservar_costos boolean NOT NULL DEFAULT true,
 ADD COLUMN kilometraje_efectivo numeric(12,2),
 ADD CONSTRAINT viaje_kilometraje_efectivo CHECK(kilometraje_efectivo IS NULL OR
 (kilometraje_efectivo >= 0 AND kilometraje_efectivo <> 'NaN' AND conservar_costos));
-- No reconstruir importes diarios ya retirados por versiones anteriores.
-- Los anulados previos conservan sus filas actuales; los vacíos quedan sin costos.
UPDATE viaje v SET conservar_costos = EXISTS(SELECT 1 FROM costo_viaje c WHERE c.id_viaje=v.id_viaje)
 OR EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_viaje=v.id_viaje AND r.estado='VIGENTE')
 OR EXISTS(SELECT 1 FROM viatico_chofer vc JOIN costo_resolucion r USING(id_viatico_chofer)
 WHERE vc.id_chofer=v.id_chofer AND vc.fecha=v.fecha_inicio AND r.estado='VIGENTE')
 WHERE estado='ANULADO';
-- Evidencia de la migración: no afirmar kilometraje efectivo en anulados previos.
CREATE TABLE migracion_057_viaje AS
 SELECT v.id_viaje,to_jsonb(v) original,
 COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM costo_viaje c WHERE c.id_viaje=v.id_viaje),'[]'::jsonb) costos_originales
 FROM viaje v WHERE v.estado='ANULADO';
DELETE FROM costo_viaje c USING viaje v WHERE c.id_viaje=v.id_viaje
 AND v.estado='ANULADO' AND c.tipo_costo='COMBUSTIBLE';
CREATE OR REPLACE FUNCTION instante_costo_diario(p_chofer INTEGER,p_fecha DATE) RETURNS TIMESTAMP
LANGUAGE sql VOLATILE AS $$
 SELECT COALESCE((SELECT min(instante_configuracion) FROM viaje
 WHERE id_chofer=p_chofer AND fecha_inicio=p_fecha AND (estado='REGISTRADO' OR conservar_costos)),instante_para_fecha(p_fecha));
$$;

CREATE OR REPLACE FUNCTION recalcular_remuneracion(p_chofer INTEGER, p_fecha DATE) RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE r remuneracion_chofer%ROWTYPE;
        c configuracion_remuneracion%ROWTYPE;
        modalidad TEXT;
        feriado_id INTEGER;
        trabajado BOOLEAN;
        domingo BOOLEAN;
        base NUMERIC(12,2);
        adicional NUMERIC(12,2);
        inicio DATE;
        fin DATE;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT tipo_remuneracion,fecha_inicio_trabajo,fecha_fin_trabajo INTO modalidad,inicio,fin FROM chofer WHERE id_chofer=p_chofer FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El chofer no existe' USING ERRCODE='23514', CONSTRAINT='remuneracion_chofer_invalido';
    END IF;
    SELECT * INTO r FROM remuneracion_chofer WHERE id_chofer=p_chofer AND fecha=p_fecha FOR UPDATE;
    IF FOUND THEN
        SELECT * INTO c FROM configuracion_remuneracion WHERE id_configuracion_remuneracion=r.id_configuracion_remuneracion FOR SHARE;
        modalidad := r.tipo_remuneracion_aplicado;
        feriado_id := r.id_feriado;
    ELSE
        SELECT * INTO c FROM configuracion_remuneracion
            WHERE tsrange(vigente_desde,vigente_hasta,'[)') @> instante_costo_diario(p_chofer,p_fecha) FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'No existe configuración de remuneración vigente para %',p_fecha
                USING ERRCODE='23514', CONSTRAINT='remuneracion_sin_configuracion';
        END IF;
        SELECT id_feriado INTO feriado_id FROM feriado WHERE fecha=p_fecha;
    END IF;
    domingo := EXTRACT(DOW FROM p_fecha)=0;
    trabajado := EXISTS (SELECT 1 FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND (estado='REGISTRADO' OR conservar_costos));
    base := CASE WHEN trabajado OR (modalidad='DIARIO_FIJO' AND NOT domingo) THEN c.importe_diario ELSE 0 END;
    adicional := CASE WHEN trabajado AND (domingo OR feriado_id IS NOT NULL) THEN c.adicional_dia_especial ELSE 0 END;
    IF inicio IS NOT NULL AND (p_fecha < inicio OR (fin IS NOT NULL AND p_fecha > fin)) THEN
        base := 0;
        adicional := 0;
    END IF;
    IF r.id_remuneracion_chofer IS NULL THEN
        INSERT INTO remuneracion_chofer(id_chofer,id_configuracion_remuneracion,id_feriado,fecha,
            tipo_remuneracion_aplicado,trabajo_realizado,es_domingo,importe_base,importe_adicional,total)
        VALUES(p_chofer,c.id_configuracion_remuneracion,feriado_id,p_fecha,modalidad,trabajado,domingo,base,adicional,base+adicional)
        RETURNING * INTO r;
    ELSE
        UPDATE remuneracion_chofer SET trabajo_realizado=trabajado,importe_base=base,importe_adicional=adicional,total=base+adicional
            WHERE id_remuneracion_chofer=r.id_remuneracion_chofer RETURNING * INTO r;
    END IF;
    -- Los costos son asignaciones del total diario, no pagos adicionales.
    DELETE FROM costo_viaje cv USING viaje v WHERE cv.id_viaje=v.id_viaje
        AND cv.id_remuneracion_chofer=r.id_remuneracion_chofer AND v.estado='ANULADO' AND NOT v.conservar_costos;
    INSERT INTO costo_viaje(id_viaje,tipo_costo,valor,descripcion,id_remuneracion_chofer)
    SELECT id_viaje,'CHOFER',
        (div(r.total*100,n) + CASE WHEN posicion<=mod(r.total*100,n) THEN 1 ELSE 0 END)/100,
        'Asignación de la remuneración diaria',r.id_remuneracion_chofer
    FROM (SELECT id_viaje,COUNT(*) OVER () AS n,ROW_NUMBER() OVER (ORDER BY id_viaje) AS posicion
        FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND (estado='REGISTRADO' OR conservar_costos)) viajes
    ON CONFLICT (id_viaje,id_remuneracion_chofer) DO UPDATE SET valor=EXCLUDED.valor;
    RETURN r.id_remuneracion_chofer;
END;
$$;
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
 WHERE (v.estado='REGISTRADO' OR v.conservar_costos) AND cv.tipo_costo='COMBUSTIBLE' AND v.fecha_inicio>=c.fecha_inicio
 UNION ALL SELECT a.id_vehiculo,a.fecha,'AJUSTE',a.id_ajuste,a.diferencia,a.motivo FROM combustible_ajuste a;

CREATE FUNCTION proteger_costos_anulacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF NEW.estado='REGISTRADO' AND NOT NEW.conservar_costos THEN
  RAISE EXCEPTION 'Un viaje registrado conserva sus costos' USING ERRCODE='23514';
 END IF;
 IF NEW.estado='ANULADO' AND NOT NEW.conservar_costos AND (
 EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_viaje=NEW.id_viaje AND r.estado='VIGENTE') OR
 (EXISTS(SELECT 1 FROM viatico_chofer vc JOIN costo_resolucion r USING(id_viatico_chofer)
 WHERE vc.id_chofer=NEW.id_chofer AND vc.fecha=NEW.fecha_inicio AND r.estado='VIGENTE')
 AND NOT EXISTS(SELECT 1 FROM viaje v WHERE v.id_viaje<>NEW.id_viaje AND v.id_chofer=NEW.id_chofer
 AND v.fecha_inicio=NEW.fecha_inicio AND (v.estado='REGISTRADO' OR v.conservar_costos)))) THEN
  RAISE EXCEPTION 'Corrija las resoluciones y documentos vigentes antes de retirar los costos'
  USING ERRCODE='23514',CONSTRAINT='viaje_costos_documentados';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER viaje_costos_guard BEFORE INSERT OR UPDATE OF estado,conservar_costos,kilometraje_efectivo ON viaje
 FOR EACH ROW EXECUTE FUNCTION proteger_costos_anulacion();
CREATE FUNCTION proteger_resolucion_viaje_anulado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF NEW.estado='VIGENTE' AND EXISTS(SELECT 1 FROM viaje WHERE id_viaje=NEW.id_viaje
 AND estado='ANULADO' AND NOT conservar_costos) THEN
  RAISE EXCEPTION 'El viaje fue declarado sin costos' USING ERRCODE='23514',CONSTRAINT='viaje_costos_documentados';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER resolucion_viaje_costos_guard BEFORE INSERT OR UPDATE ON costo_resolucion
 FOR EACH ROW EXECUTE FUNCTION proteger_resolucion_viaje_anulado();
CREATE FUNCTION proteger_estimacion_resuelta() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.tipo_costo='PEAJE' AND EXISTS(SELECT 1 FROM costo_resolucion WHERE id_viaje=OLD.id_viaje AND estado='VIGENTE')
 AND NOT EXISTS(SELECT 1 FROM costo_viaje WHERE id_viaje=OLD.id_viaje AND tipo_costo='PEAJE') THEN
  RAISE EXCEPTION 'No se puede eliminar el costo respaldado por una resolución vigente'
  USING ERRCODE='23514',CONSTRAINT='costo_resuelto_protegido';
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER costo_resuelto_guard AFTER DELETE OR UPDATE ON costo_viaje
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION proteger_estimacion_resuelta();

CREATE FUNCTION proteger_costo_sin_incurrir() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF EXISTS(SELECT 1 FROM viaje WHERE id_viaje=NEW.id_viaje AND estado='ANULADO' AND NOT conservar_costos) THEN
  RAISE EXCEPTION 'El viaje fue declarado sin costos' USING ERRCODE='23514',CONSTRAINT='viaje_costos_documentados';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER costo_viaje_incurrido_guard BEFORE INSERT OR UPDATE ON costo_viaje
 FOR EACH ROW EXECUTE FUNCTION proteger_costo_sin_incurrir();
