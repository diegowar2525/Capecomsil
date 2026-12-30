BEGIN;

ALTER TABLE combustible_ajuste
    ADD COLUMN IF NOT EXISTS fecha_hora_exacta timestamp without time zone;

WITH eventos_ordinarios AS (
    SELECT a.id_vehiculo, a.fecha_hora_exacta AS momento,
        1 AS orden, a.id_abastecimiento_combustible AS referencia, a.galones AS valor
    FROM abastecimiento_combustible a
    WHERE a.estado = 'REGISTRADO'
    UNION ALL
    SELECT v.id_vehiculo, (v.fecha_inicio + 1)::timestamp - interval '1 microsecond',
        3, v.id_viaje, -cv.galones_estimados
    FROM viaje v JOIN costo_viaje cv USING (id_viaje)
    WHERE (v.estado = 'REGISTRADO' OR v.conservar_costos) AND cv.tipo_costo = 'COMBUSTIBLE'
), eventos_acumulados AS (
    SELECT e.*, sum(e.valor) OVER (
        PARTITION BY e.id_vehiculo, e.momento::date ORDER BY e.momento, e.orden, e.referencia
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS movimiento_acumulado
    FROM eventos_ordinarios e
)
UPDATE combustible_ajuste a
SET fecha_hora_exacta = CASE
    WHEN r.movimientos_previos_del_dia = 0 THEN a.fecha::timestamp
    ELSE COALESCE((
        SELECT LEAST(
            min(e.momento) + interval '1 microsecond',
            (a.fecha + 1)::timestamp - interval '1 microsecond'
        )
        FROM eventos_acumulados e
        WHERE e.id_vehiculo = a.id_vehiculo
          AND e.momento::date = a.fecha
          AND e.movimiento_acumulado = r.movimientos_previos_del_dia
    ), (a.fecha + 1)::timestamp - interval '1 microsecond')
END
FROM combustible_ajuste_recalculo r
WHERE r.id_ajuste = a.id_ajuste AND a.fecha_hora_exacta IS NULL;

UPDATE combustible_ajuste
SET fecha_hora_exacta = (fecha + 1)::timestamp - interval '1 microsecond'
WHERE fecha_hora_exacta IS NULL;

ALTER TABLE combustible_ajuste
    ALTER COLUMN fecha_hora_exacta SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.combustible_ajuste'::regclass
          AND conname = 'combustible_ajuste_fecha_hora_coherente'
    ) THEN
        ALTER TABLE combustible_ajuste
            ADD CONSTRAINT combustible_ajuste_fecha_hora_coherente
            CHECK (fecha_hora_exacta::date = fecha);
    END IF;
END;
$$;

ALTER TABLE combustible_ajuste_auditoria
    ADD COLUMN IF NOT EXISTS fecha_hora_anterior timestamp without time zone,
    ADD COLUMN IF NOT EXISTS fecha_hora_nueva timestamp without time zone;
CREATE OR REPLACE FUNCTION completar_instante_ajuste_combustible() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.fecha IS DISTINCT FROM OLD.fecha
       AND NEW.fecha_hora_exacta IS NOT DISTINCT FROM OLD.fecha_hora_exacta THEN
        NEW.fecha_hora_exacta := NEW.fecha::timestamp + (OLD.fecha_hora_exacta::time);
    ELSIF NEW.fecha_hora_exacta IS NULL THEN
        IF NEW.fecha = timezone('America/Guayaquil', clock_timestamp())::date THEN
            NEW.fecha_hora_exacta := timezone('America/Guayaquil', clock_timestamp());
        ELSE
            NEW.fecha_hora_exacta := (NEW.fecha + 1)::timestamp - interval '1 microsecond';
        END IF;
    END IF;
    IF NEW.fecha_hora_exacta::date IS DISTINCT FROM NEW.fecha THEN
        RAISE EXCEPTION 'La fecha y hora del ajuste deben pertenecer al mismo día operativo'
            USING ERRCODE = '23514', CONSTRAINT = 'combustible_ajuste_fecha_hora_coherente';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS combustible_ajuste_instante_coherente ON combustible_ajuste;
CREATE TRIGGER combustible_ajuste_instante_coherente BEFORE INSERT OR UPDATE OF fecha, fecha_hora_exacta ON combustible_ajuste FOR EACH ROW EXECUTE FUNCTION completar_instante_ajuste_combustible();

CREATE OR REPLACE FUNCTION saldo_combustible_hasta(
    p_id_vehiculo integer,
    p_hasta timestamp without time zone,
    p_excluir_viaje integer DEFAULT NULL,
    p_antes_ajuste integer DEFAULT NULL
) RETURNS numeric
    LANGUAGE plpgsql VOLATILE
    AS $$
DECLARE
    apertura record;
    ajuste_objetivo record;
    evento record;
    saldo numeric;
BEGIN
    SELECT c.fecha_inicio, c.saldo_inicial
    INTO apertura
    FROM combustible_control c
    WHERE c.id_vehiculo = p_id_vehiculo;
    IF NOT FOUND THEN RETURN NULL; END IF;
    saldo := apertura.saldo_inicial;

    -- Las consultas normales no pasan un ajuste objetivo, pero el registro
    -- se inicializa para que sus campos sean seguros al preparar el filtro.
    SELECT NULL::timestamp without time zone AS fecha_hora_exacta, NULL::integer AS id_ajuste
    INTO ajuste_objetivo;

    IF p_antes_ajuste IS NOT NULL THEN
        SELECT a.fecha_hora_exacta, a.id_ajuste
        INTO ajuste_objetivo
        FROM combustible_ajuste a
        WHERE a.id_ajuste = p_antes_ajuste AND a.id_vehiculo = p_id_vehiculo;
        IF NOT FOUND THEN RETURN saldo; END IF;
    END IF;

    FOR evento IN
        WITH eventos_ordinarios AS (
            SELECT a.fecha_hora_exacta AS momento, 1 AS orden, a.id_abastecimiento_combustible AS referencia,
                a.galones AS valor, a.tanque_lleno, v.capacidad_combustible AS capacidad,
                'ABASTECIMIENTO'::text AS tipo
            FROM abastecimiento_combustible a JOIN vehiculo v USING (id_vehiculo)
            WHERE a.id_vehiculo = p_id_vehiculo AND a.estado = 'REGISTRADO'
                AND a.fecha_hora_exacta >= apertura.fecha_inicio::timestamp
            UNION ALL
            SELECT CASE WHEN v.fecha_inicio = p_hasta::date THEN p_hasta
                ELSE (v.fecha_inicio + 1)::timestamp - interval '1 microsecond' END,
                3, v.id_viaje, -cv.galones_estimados, false, NULL::numeric, 'CONSUMO ESTIMADO'::text
            FROM viaje v JOIN costo_viaje cv USING (id_viaje)
            WHERE v.id_vehiculo = p_id_vehiculo
                AND (v.estado = 'REGISTRADO' OR v.conservar_costos)
                AND cv.tipo_costo = 'COMBUSTIBLE' AND v.fecha_inicio >= apertura.fecha_inicio
                AND (p_excluir_viaje IS NULL OR v.id_viaje <> p_excluir_viaje)
        ), ajustes AS (
            SELECT a.id_ajuste AS referencia, a.fecha_hora_exacta AS momento,
                a.nivel_real AS valor
            FROM combustible_ajuste a
            WHERE a.id_vehiculo = p_id_vehiculo AND a.anulado_en IS NULL
                AND a.fecha >= apertura.fecha_inicio
                AND (p_antes_ajuste IS NULL OR
                    (a.fecha_hora_exacta, a.id_ajuste) <
                    (ajuste_objetivo.fecha_hora_exacta, ajuste_objetivo.id_ajuste))
        ), eventos AS (
            SELECT e.momento, e.orden, e.referencia, e.valor, e.tanque_lleno, e.capacidad, e.tipo
            FROM eventos_ordinarios e
            UNION ALL
            SELECT a.momento, 2, a.referencia, a.valor, true, NULL::numeric, 'AJUSTE'::text
            FROM ajustes a
        )
        SELECT e.* FROM eventos e
        WHERE e.momento <= p_hasta
          AND (p_antes_ajuste IS NULL OR
               e.momento < ajuste_objetivo.fecha_hora_exacta OR
               (e.momento = ajuste_objetivo.fecha_hora_exacta AND
                   (e.orden < 2 OR (e.tipo = 'AJUSTE' AND e.referencia < p_antes_ajuste))))
        ORDER BY e.momento, e.orden, e.referencia
    LOOP
        IF evento.tipo = 'ABASTECIMIENTO' AND evento.tanque_lleno THEN
            -- La API exige capacidad para nuevos registros; para filas históricas
            -- sin capacidad se conserva el cálculo aditivo anterior.
            saldo := COALESCE(evento.capacidad, saldo + evento.valor);
        ELSIF evento.tipo = 'AJUSTE' THEN
            saldo := evento.valor;
        ELSE
            saldo := saldo + evento.valor;
        END IF;
    END LOOP;
    RETURN saldo;
END;
$$;

COMMIT;


