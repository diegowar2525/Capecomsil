-- 055: vigencias por instante (hora civil de Ecuador).
-- Ejecutar dentro de una transacción, con la aplicación detenida.
SELECT pg_advisory_xact_lock(72631,1);
-- Primero conservar todos los períodos históricos inclusivos por día.

ALTER TABLE configuracion_combustible ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE configuracion_combustible SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE configuracion_combustible ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='configuracion_combustible'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE configuracion_combustible DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE configuracion_combustible ADD CONSTRAINT configuracion_combustible_vigencia_instante
    EXCLUDE USING gist (tsrange(vigente_desde,vigente_hasta,'[)') WITH &&);

ALTER TABLE configuracion_viatico ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE configuracion_viatico SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE configuracion_viatico ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='configuracion_viatico'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE configuracion_viatico DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE configuracion_viatico ADD CONSTRAINT configuracion_viatico_vigencia_instante
    EXCLUDE USING gist (tsrange(vigente_desde,vigente_hasta,'[)') WITH &&);

ALTER TABLE configuracion_remuneracion ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE configuracion_remuneracion SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE configuracion_remuneracion ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='configuracion_remuneracion'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE configuracion_remuneracion DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE configuracion_remuneracion ADD CONSTRAINT configuracion_remuneracion_vigencia_instante
    EXCLUDE USING gist (tsrange(vigente_desde,vigente_hasta,'[)') WITH &&);

ALTER TABLE tarifa ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE tarifa SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE tarifa ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='tarifa'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE tarifa DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE tarifa ADD CONSTRAINT tarifa_vigencia_instante
    EXCLUDE USING gist (id_gasolinera WITH =, id_terminal WITH =, tsrange(vigente_desde,vigente_hasta,'[)') WITH &&);

ALTER TABLE tarifa_capacidad ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE tarifa_capacidad SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE tarifa_capacidad ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='tarifa_capacidad'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE tarifa_capacidad DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE tarifa_capacidad ADD CONSTRAINT tarifa_capacidad_vigencia_instante
    EXCLUDE USING gist (id_gasolinera WITH =, capacidad_galones WITH =, tsrange(vigente_desde,vigente_hasta,'[)') WITH &&) WHERE (estado);

ALTER TABLE modalidad_tarifa_gasolinera ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE modalidad_tarifa_gasolinera SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE modalidad_tarifa_gasolinera ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='modalidad_tarifa_gasolinera'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE modalidad_tarifa_gasolinera DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE modalidad_tarifa_gasolinera ADD CONSTRAINT modalidad_tarifa_gasolinera_vigencia_instante
    EXCLUDE USING gist (id_gasolinera WITH =, tsrange(vigente_desde,vigente_hasta,'[)') WITH &&);

-- Viaje.fecha_inicio es DATE desde la evolución de fecha única.
-- No convertir la fecha operativa en una hora ficticia. Guardar solo el instante de
-- selección de configuraciones para nuevas operaciones; los viajes existentes quedan NULL.
ALTER TABLE viaje ADD COLUMN instante_configuracion TIMESTAMP;
ALTER TABLE viaje ADD CONSTRAINT viaje_instante_configuracion_fecha
    CHECK (instante_configuracion IS NULL OR instante_configuracion::date=fecha_inicio);

CREATE FUNCTION instante_para_fecha(p_fecha DATE) RETURNS TIMESTAMP
LANGUAGE sql VOLATILE AS $$
    SELECT CASE WHEN p_fecha=timezone('America/Guayaquil',clock_timestamp())::date
        THEN timezone('America/Guayaquil',clock_timestamp())
        ELSE (p_fecha+1)::timestamp-interval '1 microsecond' END;
$$;

CREATE FUNCTION preparar_instante_configuracion_viaje() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='INSERT' THEN
        IF NEW.instante_configuracion IS NULL THEN
            NEW.instante_configuracion := instante_para_fecha(NEW.fecha_inicio);
        END IF;
    ELSIF NEW.fecha_inicio IS DISTINCT FROM OLD.fecha_inicio THEN
        IF NEW.instante_configuracion IS NOT DISTINCT FROM OLD.instante_configuracion OR NEW.instante_configuracion IS NULL THEN
            NEW.instante_configuracion := instante_para_fecha(NEW.fecha_inicio);
        END IF;
    ELSIF NEW.instante_configuracion IS DISTINCT FROM OLD.instante_configuracion THEN
        RAISE EXCEPTION 'No se puede modificar el instante de referencia sin cambiar la fecha del viaje'
            USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER a00_viaje_instante_configuracion BEFORE INSERT OR UPDATE OF fecha_inicio,instante_configuracion ON viaje
    FOR EACH ROW EXECUTE FUNCTION preparar_instante_configuracion_viaje();

-- En un viaje antiguo no se conoce el instante original: verificar que su referencia
-- histórica cubra alguna parte de ese día, sin reasignar importes ni afirmar una hora.
CREATE FUNCTION vigencia_aplica_viaje(p_desde TIMESTAMP,p_hasta TIMESTAMP,p_fecha DATE,p_instante TIMESTAMP)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN p_instante IS NULL
        THEN tsrange(p_desde,p_hasta,'[)') && tsrange(p_fecha::timestamp,(p_fecha+1)::timestamp,'[)')
        ELSE tsrange(p_desde,p_hasta,'[)') @> p_instante END;
$$;

CREATE OR REPLACE FUNCTION proteger_historial_tarifa() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF EXISTS (SELECT 1 FROM detalle_viaje WHERE id_tarifa = OLD.id_tarifa) THEN
        IF NEW.id_gasolinera IS DISTINCT FROM OLD.id_gasolinera
            OR NEW.id_terminal IS DISTINCT FROM OLD.id_terminal
            OR NEW.valor_por_galon IS DISTINCT FROM OLD.valor_por_galon
            OR EXISTS (
                SELECT 1 FROM detalle_viaje d JOIN viaje v USING (id_viaje)
                WHERE d.id_tarifa = OLD.id_tarifa
                AND (NOT vigencia_aplica_viaje(NEW.vigente_desde,NEW.vigente_hasta,v.fecha_inicio,v.instante_configuracion))
            ) THEN
            RAISE EXCEPTION 'La modificación altera el historial de viajes'
                USING ERRCODE = '23514', CONSTRAINT = 'tarifa_historial';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION proteger_historial_modalidad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        IF EXISTS(SELECT 1 FROM detalle_viaje WHERE id_modalidad_tarifa=OLD.id_modalidad_tarifa) THEN
            RAISE EXCEPTION 'La modalidad tiene viajes asociados' USING ERRCODE='23514',CONSTRAINT='modalidad_historial';
        END IF;
        RETURN OLD;
    END IF;
    IF EXISTS(SELECT 1 FROM detalle_viaje d JOIN viaje v USING(id_viaje)
        WHERE d.id_modalidad_tarifa=OLD.id_modalidad_tarifa AND
        (NEW.id_gasolinera<>OLD.id_gasolinera OR NEW.modalidad<>OLD.modalidad
        OR NOT vigencia_aplica_viaje(NEW.vigente_desde,NEW.vigente_hasta,v.fecha_inicio,v.instante_configuracion))) THEN
        RAISE EXCEPTION 'El cambio de modalidad excluiría viajes ya registrados; elija otra fecha'
        USING ERRCODE='23514',CONSTRAINT='modalidad_historial';
    END IF;
    RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION proteger_historial_tarifa_capacidad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF EXISTS(SELECT 1 FROM detalle_viaje d JOIN viaje v USING(id_viaje)
        WHERE d.id_tarifa_capacidad=OLD.id_tarifa_capacidad AND
        (NEW.id_gasolinera<>OLD.id_gasolinera OR NEW.capacidad_galones<>OLD.capacidad_galones
        OR NEW.valor_por_galon<>OLD.valor_por_galon OR NEW.estado<>OLD.estado
        OR NOT vigencia_aplica_viaje(NEW.vigente_desde,NEW.vigente_hasta,v.fecha_inicio,v.instante_configuracion))) THEN
        RAISE EXCEPTION 'La modificación altera el historial de viajes'
        USING ERRCODE='23514',CONSTRAINT='tarifa_capacidad_historial';
    END IF;
    RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION proteger_configuracion_remuneracion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    IF EXISTS (SELECT 1 FROM remuneracion_chofer WHERE id_configuracion_remuneracion=OLD.id_configuracion_remuneracion
        AND (NEW.importe_diario<>OLD.importe_diario OR NEW.adicional_dia_especial<>OLD.adicional_dia_especial
            OR NEW.vigente_desde IS DISTINCT FROM OLD.vigente_desde OR fecha<NEW.fecha_inicio OR fecha>NEW.fecha_fin)) THEN
        RAISE EXCEPTION 'La configuración ya se utilizó: cree una nueva vigencia para cambiar los importes'
            USING ERRCODE='23514', CONSTRAINT='remuneracion_historial';
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION proteger_configuracion_costos() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE usada BOOLEAN; fuera BOOLEAN; cambio BOOLEAN;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='INSERT' THEN RETURN NEW; END IF;
    IF TG_TABLE_NAME='configuracion_combustible' THEN
        SELECT EXISTS(SELECT 1 FROM costo_viaje WHERE id_configuracion_combustible=OLD.id_configuracion_combustible) INTO usada;
        IF TG_OP='UPDATE' THEN
            cambio := NEW.consumo_galones_km<>OLD.consumo_galones_km OR NEW.precio_por_galon<>OLD.precio_por_galon;
            SELECT EXISTS(SELECT 1 FROM costo_viaje c JOIN viaje v USING(id_viaje)
                WHERE c.id_configuracion_combustible=OLD.id_configuracion_combustible
                AND (NOT vigencia_aplica_viaje(NEW.vigente_desde,NEW.vigente_hasta,v.fecha_inicio,v.instante_configuracion))) INTO fuera;
        END IF;
    ELSIF TG_TABLE_NAME='configuracion_viatico' THEN
        SELECT EXISTS(SELECT 1 FROM viatico_chofer WHERE id_configuracion_viatico=OLD.id_configuracion_viatico) INTO usada;
        IF TG_OP='UPDATE' THEN
            cambio := NEW.importe_diario<>OLD.importe_diario OR NEW.vigente_desde IS DISTINCT FROM OLD.vigente_desde;
            SELECT EXISTS(SELECT 1 FROM viatico_chofer WHERE id_configuracion_viatico=OLD.id_configuracion_viatico
                AND (fecha<NEW.fecha_inicio OR fecha>NEW.fecha_fin)) INTO fuera;
        END IF;
    ELSE
        SELECT EXISTS(SELECT 1 FROM tramo_viaje WHERE id_configuracion_peaje_trayecto=OLD.id_configuracion_peaje_trayecto) INTO usada;
        IF TG_OP='UPDATE' THEN
            cambio := NEW.importe<>OLD.importe OR NEW.id_trayecto<>OLD.id_trayecto;
            SELECT EXISTS(SELECT 1 FROM tramo_viaje t JOIN viaje v USING(id_viaje)
                WHERE t.id_configuracion_peaje_trayecto=OLD.id_configuracion_peaje_trayecto
                AND (NOT vigencia_aplica_viaje(NEW.vigente_desde,NEW.vigente_hasta,v.fecha_inicio,v.instante_configuracion))) INTO fuera;
        END IF;
    END IF;
    IF usada AND (TG_OP='DELETE' OR cambio OR fuera) THEN
        RAISE EXCEPTION 'La configuración ya fue utilizada; conserve sus importes y las fechas históricas'
            USING ERRCODE='23514', CONSTRAINT='costos_configuracion_historial';
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION preparar_modalidad_entrega() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE fecha TIMESTAMP; dia DATE; referencia TIMESTAMP;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT fecha_inicio,instante_configuracion INTO dia,referencia FROM viaje WHERE id_viaje=NEW.id_viaje FOR UPDATE;
    fecha := COALESCE(referencia,instante_para_fecha(dia));
    IF NEW.id_tarifa IS NOT NULL THEN
        SELECT id_gasolinera,id_terminal INTO NEW.id_gasolinera,NEW.id_terminal
        FROM tarifa WHERE id_tarifa=NEW.id_tarifa FOR UPDATE;
    ELSE
        SELECT id_gasolinera INTO NEW.id_gasolinera FROM tarifa_capacidad
        WHERE id_tarifa_capacidad=NEW.id_tarifa_capacidad FOR UPDATE;
    END IF;
    -- Conservar la modalidad original de entregas antiguas si sigue siendo válida.
    IF TG_OP='UPDATE' THEN
        IF NEW.id_viaje=OLD.id_viaje AND EXISTS (
            SELECT 1 FROM modalidad_tarifa_gasolinera m
            WHERE m.id_modalidad_tarifa=OLD.id_modalidad_tarifa AND m.id_gasolinera=NEW.id_gasolinera
                AND vigencia_aplica_viaje(m.vigente_desde,m.vigente_hasta,dia,referencia)
        ) THEN
            NEW.id_modalidad_tarifa := OLD.id_modalidad_tarifa;
            RETURN NEW;
        END IF;
    END IF;
    SELECT id_modalidad_tarifa INTO NEW.id_modalidad_tarifa FROM modalidad_tarifa_gasolinera
    WHERE id_gasolinera=NEW.id_gasolinera AND tsrange(vigente_desde,vigente_hasta,'[)') @> fecha FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe modalidad vigente para la gasolinera y fecha'
        USING ERRCODE='23514',CONSTRAINT='modalidad_no_vigente';
    END IF;
    RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION validar_tarifas_viaje_final() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE registro RECORD; fecha DATE; referencia TIMESTAMP; capacidad NUMERIC;
BEGIN
    SELECT v.fecha_inicio,v.instante_configuracion,veh.capacidad_transporte INTO fecha,referencia,capacidad
    FROM viaje v JOIN vehiculo veh USING(id_vehiculo) WHERE v.id_viaje=NEW.id_viaje FOR UPDATE OF v;
    FOR registro IN SELECT d.*,m.modalidad,m.vigente_desde mi,m.vigente_hasta mf,
        COALESCE(t.vigente_desde,c.vigente_desde) ti,COALESCE(t.vigente_hasta,c.vigente_hasta) tf,
        c.capacidad_galones capacidad_tarifa,c.estado capacidad_activa
        FROM detalle_viaje d JOIN modalidad_tarifa_gasolinera m USING(id_modalidad_tarifa)
        LEFT JOIN tarifa t USING(id_tarifa) LEFT JOIN tarifa_capacidad c USING(id_tarifa_capacidad)
        WHERE d.id_viaje=NEW.id_viaje
    LOOP
        IF NOT vigencia_aplica_viaje(registro.mi,registro.mf,fecha,referencia) OR NOT vigencia_aplica_viaje(registro.ti,registro.tf,fecha,referencia)
            OR (registro.modalidad='POR_TERMINAL' AND registro.id_tarifa IS NULL)
            OR (registro.modalidad='POR_CAPACIDAD' AND (registro.id_tarifa_capacidad IS NULL
                OR registro.capacidad_tarifa<>capacidad OR NOT registro.capacidad_activa)) THEN
            RAISE EXCEPTION 'La modalidad o tarifa no corresponde a la fecha y capacidad del viaje'
            USING ERRCODE='23514',CONSTRAINT='viaje_modalidad_tarifa';
        END IF;
    END LOOP;
    RETURN NULL;
END; $$;

-- Instante de referencia de un nuevo costo diario; nunca sustituye una referencia ya guardada.
CREATE FUNCTION instante_costo_diario(p_chofer INTEGER,p_fecha DATE) RETURNS TIMESTAMP
LANGUAGE sql VOLATILE AS $$
    SELECT COALESCE((SELECT min(instante_configuracion) FROM viaje
        WHERE id_chofer=p_chofer AND fecha_inicio=p_fecha AND estado='REGISTRADO'),
        instante_para_fecha(p_fecha));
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
    trabajado := EXISTS (SELECT 1 FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND estado='REGISTRADO');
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
        AND cv.id_remuneracion_chofer=r.id_remuneracion_chofer AND v.estado='ANULADO';
    INSERT INTO costo_viaje(id_viaje,tipo_costo,valor,descripcion,id_remuneracion_chofer)
    SELECT id_viaje,'CHOFER',
        (div(r.total*100,n) + CASE WHEN posicion<=mod(r.total*100,n) THEN 1 ELSE 0 END)/100,
        'Asignación de la remuneración diaria',r.id_remuneracion_chofer
    FROM (SELECT id_viaje,COUNT(*) OVER () AS n,ROW_NUMBER() OVER (ORDER BY id_viaje) AS posicion
        FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND estado='REGISTRADO') viajes
    ON CONFLICT (id_viaje,id_remuneracion_chofer) DO UPDATE SET valor=EXCLUDED.valor;
    RETURN r.id_remuneracion_chofer;
END;
$$;

-- Las fechas de presentación son proyecciones del intervalo real.
-- INSERT sin fecha_inicio ni vigente_desde = alta ordinaria automática.
-- INSERT con fecha_inicio o vigente_desde = carga histórica explícita (sin cierre implícito).
-- La API del paso 2 no deberá aceptar estas columnas desde el usuario.
CREATE FUNCTION gestionar_vigencia_instante() RETURNS trigger LANGUAGE plpgsql AS $$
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
            IF TG_TABLE_NAME='tarifa_capacidad' THEN
                IF NOT NEW.estado THEN
                    RAISE EXCEPTION 'La nueva tarifa automática debe estar activa' USING ERRCODE='23514';
                END IF;
                filtro := filtro || ' AND t.estado';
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
        -- Compatibilidad con cargas antiguas que todavía escriben fechas de calendario.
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

DROP TRIGGER peaje_vigencia ON configuracion_peaje_trayecto;
-- Normalizar las fechas visibles de peajes ya existentes sin alterar sus instantes.
-- El trigger histórico permanece activo: cualquier inconsistencia real aborta la migración.


CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_combustible
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante();
ALTER TABLE configuracion_combustible ADD CONSTRAINT configuracion_combustible_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE configuracion_combustible ADD CONSTRAINT configuracion_combustible_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_viatico
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante();
ALTER TABLE configuracion_viatico ADD CONSTRAINT configuracion_viatico_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE configuracion_viatico ADD CONSTRAINT configuracion_viatico_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_remuneracion
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante();
ALTER TABLE configuracion_remuneracion ADD CONSTRAINT configuracion_remuneracion_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE configuracion_remuneracion ADD CONSTRAINT configuracion_remuneracion_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON tarifa
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_gasolinera', 'id_terminal');
ALTER TABLE tarifa ADD CONSTRAINT tarifa_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE tarifa ADD CONSTRAINT tarifa_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON tarifa_capacidad
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_gasolinera', 'capacidad_galones');
ALTER TABLE tarifa_capacidad ADD CONSTRAINT tarifa_capacidad_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE tarifa_capacidad ADD CONSTRAINT tarifa_capacidad_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON modalidad_tarifa_gasolinera
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_gasolinera');
ALTER TABLE modalidad_tarifa_gasolinera ADD CONSTRAINT modalidad_tarifa_gasolinera_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE modalidad_tarifa_gasolinera ADD CONSTRAINT modalidad_tarifa_gasolinera_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_peaje_trayecto
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_trayecto');
UPDATE configuracion_peaje_trayecto
SET vigente_desde=vigente_desde, vigente_hasta=vigente_hasta
WHERE fecha_inicio IS DISTINCT FROM vigente_desde::date
   OR fecha_fin IS DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date;
ALTER TABLE configuracion_peaje_trayecto ADD CONSTRAINT configuracion_peaje_trayecto_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE configuracion_peaje_trayecto ADD CONSTRAINT configuracion_peaje_trayecto_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

-- Una gasolinera nueva comienza con POR_TERMINAL desde su alta.
-- Solo la carga histórica habilita la modalidad inicial desde el origen del calendario.
CREATE OR REPLACE FUNCTION iniciar_modalidad_gasolinera() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('capecomsil.carga_historica',true)='on' THEN
        INSERT INTO modalidad_tarifa_gasolinera(id_gasolinera,modalidad,fecha_inicio)
        VALUES (NEW.id_gasolinera,'POR_TERMINAL','0001-01-01');
    ELSE
        INSERT INTO modalidad_tarifa_gasolinera(id_gasolinera,modalidad)
        VALUES (NEW.id_gasolinera,'POR_TERMINAL');
    END IF;
    RETURN NEW;
END; $$;
