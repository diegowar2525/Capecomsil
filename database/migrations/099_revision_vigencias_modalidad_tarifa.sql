BEGIN;

ALTER TABLE modalidad_tarifa_gasolinera ADD COLUMN IF NOT EXISTS reemplazada_en timestamptz;
ALTER TABLE modalidad_tarifa_gasolinera
    DROP CONSTRAINT IF EXISTS modalidad_tarifa_gasolinera_vigencia_instante,
    ADD CONSTRAINT modalidad_tarifa_gasolinera_vigencia_instante EXCLUDE USING gist
    (id_gasolinera WITH =, tsrange(vigente_desde, vigente_hasta, '[)') WITH &&)
    WHERE (reemplazada_en IS NULL);

ALTER TABLE revision_vigencia_operativa
    DROP CONSTRAINT IF EXISTS revision_vigencia_operativa_catalogo_check,
    ADD CONSTRAINT revision_vigencia_operativa_catalogo_check
    CHECK (catalogo IN ('configuracion_combustible', 'tarifa', 'tarifa_capacidad', 'modalidad_tarifa_gasolinera'));

CREATE OR REPLACE FUNCTION gestionar_vigencia_instante() RETURNS trigger
    LANGUAGE plpgsql
    AS $_$
DECLARE instante TIMESTAMP; filtro TEXT := ''; clave TEXT; modo_auto BOOLEAN;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='INSERT' THEN
        modo_auto := NEW.fecha_inicio IS NULL AND NEW.vigente_desde IS NULL;
        IF modo_auto THEN
            IF NEW.fecha_fin IS NOT NULL OR NEW.vigente_hasta IS NOT NULL THEN
                RAISE EXCEPTION 'Una nueva vigencia automática debe quedar abierta' USING ERRCODE='23514';
            END IF;
            instante := timezone('America/Guayaquil',clock_timestamp());
            FOREACH clave IN ARRAY COALESCE(TG_ARGV, ARRAY[]::TEXT[]) LOOP
                filtro := filtro || format(' AND to_jsonb(t)->%L = $2->%L',clave,clave);
            END LOOP;
            IF TG_TABLE_NAME IN ('tarifa', 'tarifa_capacidad') THEN
                IF NOT NEW.estado THEN
                    RAISE EXCEPTION 'La nueva tarifa automática debe estar activa' USING ERRCODE='23514';
                END IF;
                filtro := filtro || ' AND t.estado';
            END IF;
            IF TG_TABLE_NAME IN ('configuracion_remuneracion', 'configuracion_combustible', 'tarifa', 'tarifa_capacidad', 'modalidad_tarifa_gasolinera') THEN
                filtro := filtro || ' AND t.reemplazada_en IS NULL';
            END IF;
            EXECUTE format('UPDATE %I.%I t SET vigente_hasta=$1 WHERE tsrange(t.vigente_desde,t.vigente_hasta,''[)'') @> $1 %s',
                TG_TABLE_SCHEMA,TG_TABLE_NAME,filtro) USING instante,to_jsonb(NEW);
            NEW.vigente_desde := instante;
        ELSE
            IF NEW.vigente_desde IS NULL THEN NEW.vigente_desde := NEW.fecha_inicio::timestamp; END IF;
            IF NEW.vigente_hasta IS NULL AND NEW.fecha_fin IS NOT NULL THEN
                NEW.vigente_hasta := (NEW.fecha_fin+1)::timestamp;
            END IF;
        END IF;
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
END $_$;

COMMIT;
