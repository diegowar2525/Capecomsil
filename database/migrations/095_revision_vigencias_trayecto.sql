BEGIN;

ALTER TABLE configuracion_peaje_trayecto ADD COLUMN reemplazada_en timestamptz;
ALTER TABLE configuracion_viatico_trayecto ADD COLUMN reemplazada_en timestamptz;
ALTER TABLE configuracion_peaje_trayecto DROP CONSTRAINT peaje_vigencia_instante,
    ADD CONSTRAINT peaje_vigencia_instante EXCLUDE USING gist
    (id_trayecto WITH =, tsrange(vigente_desde, vigente_hasta, '[)') WITH &&) WHERE (reemplazada_en IS NULL);
ALTER TABLE configuracion_viatico_trayecto
    DROP CONSTRAINT configuracion_viatico_trayecto_id_trayecto_tsrange_excl,
    ADD CONSTRAINT viatico_trayecto_vigencia_instante EXCLUDE USING gist
    (id_trayecto WITH =, tsrange(vigente_desde, vigente_hasta, '[)') WITH &&) WHERE (reemplazada_en IS NULL);

-- La inserción ordinaria cierra solo la revisión que aplica a registros nuevos.
CREATE FUNCTION gestionar_vigencia_de_trayecto() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE instante timestamp;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP = 'INSERT' AND NEW.fecha_inicio IS NULL AND NEW.vigente_desde IS NULL THEN
        IF NEW.fecha_fin IS NOT NULL OR NEW.vigente_hasta IS NOT NULL THEN
            RAISE EXCEPTION 'Una nueva vigencia automática debe quedar abierta' USING ERRCODE='23514';
        END IF;
        instante := timezone('America/Guayaquil',clock_timestamp());
        EXECUTE format('UPDATE %I.%I SET vigente_hasta=$1 WHERE id_trayecto=$2
            AND reemplazada_en IS NULL AND tsrange(vigente_desde,vigente_hasta,''[)'') @> $1',
            TG_TABLE_SCHEMA,TG_TABLE_NAME) USING instante,NEW.id_trayecto;
        NEW.vigente_desde := instante;
    ELSIF TG_OP = 'INSERT' THEN
        NEW.vigente_desde := COALESCE(NEW.vigente_desde, NEW.fecha_inicio::timestamp);
        NEW.vigente_hasta := COALESCE(NEW.vigente_hasta, (NEW.fecha_fin + 1)::timestamp);
    ELSE
        IF NEW.vigente_desde IS NOT DISTINCT FROM OLD.vigente_desde AND NEW.fecha_inicio IS DISTINCT FROM OLD.fecha_inicio THEN
            NEW.vigente_desde := NEW.fecha_inicio::timestamp;
        END IF;
        IF NEW.vigente_hasta IS NOT DISTINCT FROM OLD.vigente_hasta AND NEW.fecha_fin IS DISTINCT FROM OLD.fecha_fin THEN
            NEW.vigente_hasta := (NEW.fecha_fin+1)::timestamp;
        END IF;
    END IF;
    IF NEW.vigente_desde IS NULL OR (NEW.vigente_hasta IS NOT NULL AND NEW.vigente_hasta<=NEW.vigente_desde) THEN
        RAISE EXCEPTION 'Intervalo de vigencia inválido' USING ERRCODE='23514';
    END IF;
    NEW.fecha_inicio := NEW.vigente_desde::date;
    NEW.fecha_fin := (NEW.vigente_hasta - interval '1 microsecond')::date;
    RETURN NEW;
END $$;

CREATE OR REPLACE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_peaje_trayecto
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_de_trayecto();
CREATE OR REPLACE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_viatico_trayecto
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_de_trayecto();

ALTER TABLE alta_historica_trayecto ADD COLUMN detalle jsonb;

CREATE TABLE viatico_trayecto_preservado (
    id_viaje integer PRIMARY KEY REFERENCES viaje(id_viaje) ON DELETE CASCADE,
    id_chofer integer NOT NULL REFERENCES chofer(id_chofer),
    fecha date NOT NULL
);

COMMIT;
