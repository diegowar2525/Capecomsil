BEGIN;

ALTER TABLE remuneracion_chofer ADD COLUMN dentro_periodo_aplicado boolean;

CREATE TABLE revision_periodos_trabajo_chofer (
    id_revision bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_chofer integer REFERENCES chofer(id_chofer) ON DELETE SET NULL,
    nombre_chofer text NOT NULL,
    id_usuario integer NOT NULL REFERENCES usuario(id_usuario),
    motivo text NOT NULL CHECK (btrim(motivo) <> ''),
    antes jsonb NOT NULL,
    despues jsonb NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE OR REPLACE FUNCTION recalcular_periodo_laboral() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE dia DATE;
BEGIN
    IF current_setting('capecomsil.revisando_periodos', true) = 'on' THEN
        RETURN NEW;
    END IF;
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
            WHERE reemplazada_en IS NULL AND tsrange(vigente_desde,vigente_hasta,'[)') @> instante_costo_diario(p_chofer,p_fecha) FOR SHARE;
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
    IF NOT COALESCE(r.dentro_periodo_aplicado, inicio IS NULL OR EXISTS (
        SELECT 1 FROM chofer_periodos_trabajo p WHERE p.id_chofer = p_chofer
            AND daterange(p.fecha_inicio, p.fecha_fin, '[]') @> p_fecha
    )) THEN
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
