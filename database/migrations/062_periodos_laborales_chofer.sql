BEGIN;

CREATE TABLE chofer_periodo_adicional (
    id_chofer integer NOT NULL REFERENCES chofer(id_chofer) ON DELETE CASCADE,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    PRIMARY KEY (id_chofer, fecha_inicio),
    CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio),
    EXCLUDE USING gist (id_chofer WITH =, daterange(fecha_inicio, fecha_fin, '[]') WITH &&)
);

CREATE VIEW chofer_periodos_trabajo AS
    SELECT id_chofer, fecha_inicio_trabajo AS fecha_inicio, fecha_fin_trabajo AS fecha_fin
    FROM chofer WHERE fecha_inicio_trabajo IS NOT NULL
    UNION ALL
    SELECT id_chofer, fecha_inicio, fecha_fin FROM chofer_periodo_adicional;

CREATE FUNCTION validar_orden_periodos_trabajo() RETURNS trigger
    LANGUAGE plpgsql AS $$
BEGIN
    IF TG_TABLE_NAME = 'chofer' THEN
        IF EXISTS (
            SELECT 1 FROM chofer_periodo_adicional p WHERE p.id_chofer = NEW.id_chofer
                AND (NEW.fecha_fin_trabajo IS NULL OR p.fecha_inicio <= NEW.fecha_fin_trabajo)
        ) THEN
            RAISE EXCEPTION 'Cierra el primer período antes de iniciar otro' USING ERRCODE = '23514';
        END IF;
    ELSE
        PERFORM 1 FROM chofer c WHERE c.id_chofer = NEW.id_chofer
            AND c.fecha_fin_trabajo < NEW.fecha_inicio FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'El período debe empezar después del primero' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END; $$;

CREATE TRIGGER validar_primer_periodo_trabajo BEFORE UPDATE OF fecha_inicio_trabajo, fecha_fin_trabajo ON chofer
    FOR EACH ROW EXECUTE FUNCTION validar_orden_periodos_trabajo();

CREATE TRIGGER validar_periodo_adicional BEFORE INSERT OR UPDATE ON chofer_periodo_adicional
    FOR EACH ROW EXECUTE FUNCTION validar_orden_periodos_trabajo();

CREATE OR REPLACE FUNCTION recalcular_periodo_laboral() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE dia DATE;
BEGIN
    IF NEW.fecha_inicio_trabajo IS DISTINCT FROM OLD.fecha_inicio_trabajo OR NEW.fecha_fin_trabajo IS DISTINCT FROM OLD.fecha_fin_trabajo THEN
        FOR dia IN
            SELECT fecha FROM remuneracion_chofer WHERE id_chofer=NEW.id_chofer
              AND (daterange(OLD.fecha_inicio_trabajo, OLD.fecha_fin_trabajo, '[]') @> fecha)
                  IS DISTINCT FROM (daterange(NEW.fecha_inicio_trabajo, NEW.fecha_fin_trabajo, '[]') @> fecha)
            ORDER BY fecha
        LOOP
            PERFORM recalcular_remuneracion(NEW.id_chofer,dia);
        END LOOP;
    END IF;
    RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION recalcular_remuneracion(p_chofer integer, p_fecha date) RETURNS integer
    LANGUAGE plpgsql
    AS $$
DECLARE r remuneracion_chofer%ROWTYPE;
        c configuracion_remuneracion%ROWTYPE;
        modalidad TEXT;
        feriado_id INTEGER;
        trabajado BOOLEAN;
        domingo BOOLEAN;
        base NUMERIC(12,2);
        adicional NUMERIC(12,2);
        inicio DATE;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT tipo_remuneracion,fecha_inicio_trabajo INTO modalidad,inicio FROM chofer WHERE id_chofer=p_chofer FOR UPDATE;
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
    IF inicio IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM chofer_periodos_trabajo p WHERE p.id_chofer = p_chofer
            AND daterange(p.fecha_inicio, p.fecha_fin, '[]') @> p_fecha
    ) THEN
        base := 0;
        adicional := 0;
    END IF;
    -- El comprobante conserva el adicional aplicado aunque vuelva a calcularse el reparto.
    adicional := COALESCE(r.adicional_historico, adicional);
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

COMMIT;
