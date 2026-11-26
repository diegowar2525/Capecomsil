-- Capacidades independientes. Se conserva la existencia y el historial de combustible.
ALTER TABLE vehiculo RENAME COLUMN capacidad_galones TO capacidad_transporte;
ALTER TABLE vehiculo ADD COLUMN capacidad_combustible numeric(12,4)
 CONSTRAINT vehiculo_capacidad_combustible_positiva CHECK(capacidad_combustible>0 AND capacidad_combustible<>'NaN'::numeric);
ALTER TABLE vehiculo ADD CONSTRAINT vehiculo_capacidad_transporte_valida CHECK(capacidad_transporte>0 AND capacidad_transporte<>'NaN'::numeric);
UPDATE vehiculo v SET capacidad_combustible=c.capacidad_galones FROM combustible_control c WHERE c.id_vehiculo=v.id_vehiculo;
ALTER TABLE combustible_control DROP COLUMN capacidad_galones;
ALTER TABLE combustible_control ADD CONSTRAINT combustible_saldo_inicial_no_negativo CHECK(saldo_inicial>=0);
COMMENT ON COLUMN vehiculo.capacidad_transporte IS 'Capacidad de carga del tanquero en galones';
COMMENT ON COLUMN vehiculo.capacidad_combustible IS 'Capacidad del tanque que alimenta el motor, en galones estadounidenses; NULL si se desconoce';
CREATE FUNCTION validar_capacidad_combustible_vehiculo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE saldo numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF NEW.capacidad_combustible IS DISTINCT FROM OLD.capacidad_combustible
    AND EXISTS(SELECT 1 FROM combustible_control WHERE id_vehiculo=NEW.id_vehiculo) THEN
  SELECT COALESCE(sum(galones),0) INTO saldo FROM combustible_movimiento
   WHERE id_vehiculo=NEW.id_vehiculo AND fecha<=(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date;
  IF NEW.capacidad_combustible IS NULL OR NEW.capacidad_combustible<saldo THEN
   RAISE EXCEPTION 'La capacidad del tanque no puede ser menor que el saldo actual ni quedar vacía'
    USING ERRCODE='23514',CONSTRAINT='vehiculo_combustible_saldo';
  END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER vehiculo_combustible_saldo BEFORE UPDATE OF capacidad_combustible ON vehiculo
 FOR EACH ROW EXECUTE FUNCTION validar_capacidad_combustible_vehiculo();
CREATE FUNCTION validar_nivel_combustible() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE capacidad numeric; nivel numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 SELECT capacidad_combustible INTO capacidad FROM vehiculo WHERE id_vehiculo=NEW.id_vehiculo;
 IF TG_TABLE_NAME='combustible_control' THEN nivel:=NEW.saldo_inicial;
 ELSE nivel:=NEW.nivel_real; END IF;
 IF capacidad IS NULL OR nivel<0 OR nivel>capacidad THEN
  RAISE EXCEPTION 'El nivel de combustible debe estar entre cero y la capacidad del tanque configurado'
   USING ERRCODE='23514',CONSTRAINT='combustible_nivel_capacidad';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER combustible_apertura_capacidad BEFORE INSERT OR UPDATE ON combustible_control
 FOR EACH ROW EXECUTE FUNCTION validar_nivel_combustible();
CREATE TRIGGER combustible_ajuste_capacidad BEFORE INSERT OR UPDATE ON combustible_ajuste
 FOR EACH ROW EXECUTE FUNCTION validar_nivel_combustible();
CREATE OR REPLACE FUNCTION validar_tarifas_viaje_final() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE registro RECORD; fecha DATE; capacidad NUMERIC;
BEGIN
    SELECT v.fecha_inicio::date,veh.capacidad_transporte INTO fecha,capacidad
    FROM viaje v JOIN vehiculo veh USING(id_vehiculo) WHERE v.id_viaje=NEW.id_viaje FOR UPDATE OF v;
    FOR registro IN SELECT d.*,m.modalidad,m.fecha_inicio mi,m.fecha_fin mf,
        COALESCE(t.fecha_inicio,c.fecha_inicio) ti,COALESCE(t.fecha_fin,c.fecha_fin) tf,
        c.capacidad_galones capacidad_tarifa,c.estado capacidad_activa
        FROM detalle_viaje d JOIN modalidad_tarifa_gasolinera m USING(id_modalidad_tarifa)
        LEFT JOIN tarifa t USING(id_tarifa) LEFT JOIN tarifa_capacidad c USING(id_tarifa_capacidad)
        WHERE d.id_viaje=NEW.id_viaje
    LOOP
        IF fecha<registro.mi OR fecha>registro.mf OR fecha<registro.ti OR fecha>registro.tf
            OR (registro.modalidad='POR_TERMINAL' AND registro.id_tarifa IS NULL)
            OR (registro.modalidad='POR_CAPACIDAD' AND (registro.id_tarifa_capacidad IS NULL
                OR registro.capacidad_tarifa<>capacidad OR NOT registro.capacidad_activa)) THEN
            RAISE EXCEPTION 'La modalidad o tarifa no corresponde a la fecha y capacidad del viaje'
            USING ERRCODE='23514',CONSTRAINT='viaje_modalidad_tarifa';
        END IF;
    END LOOP;
    RETURN NULL;
END; $$;
