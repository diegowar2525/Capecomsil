-- Las fechas visibles se conservan; los instantes permiten reemplazos el mismo día.
ALTER TABLE configuracion_peaje_trayecto ADD COLUMN vigente_desde TIMESTAMP;
ALTER TABLE configuracion_peaje_trayecto ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE configuracion_peaje_trayecto SET vigente_desde = fecha_inicio::timestamp,
    vigente_hasta = (fecha_fin + 1)::timestamp;
ALTER TABLE configuracion_peaje_trayecto ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid = 'configuracion_peaje_trayecto'::regclass AND contype = 'x'
    LOOP EXECUTE format('ALTER TABLE configuracion_peaje_trayecto DROP CONSTRAINT %I', restriccion); END LOOP;
END $$;
ALTER TABLE configuracion_peaje_trayecto ADD CONSTRAINT peaje_vigencia_instante
    EXCLUDE USING gist (id_trayecto WITH =, tsrange(vigente_desde, vigente_hasta, '[)') WITH &&);
CREATE FUNCTION sincronizar_vigencia_peaje() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.vigente_desde IS NULL THEN NEW.vigente_desde := NEW.fecha_inicio::timestamp; END IF;
    IF TG_OP = 'INSERT' AND NEW.vigente_hasta IS NULL AND NEW.fecha_fin IS NOT NULL THEN
        NEW.vigente_hasta := (NEW.fecha_fin + 1)::timestamp;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER peaje_vigencia BEFORE INSERT ON configuracion_peaje_trayecto
    FOR EACH ROW EXECUTE FUNCTION sincronizar_vigencia_peaje();
