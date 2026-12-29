BEGIN;

-- Se conserva fecha_hora como fecha económica para facturas y vistas existentes.
-- Los registros anteriores quedan a las 00:00 porque no guardaban hora.
ALTER TABLE abastecimiento_combustible
    ADD COLUMN fecha_hora_exacta timestamp without time zone;

UPDATE abastecimiento_combustible
SET fecha_hora_exacta = fecha_hora::timestamp
WHERE fecha_hora_exacta IS NULL;

ALTER TABLE abastecimiento_combustible
    ALTER COLUMN fecha_hora_exacta SET NOT NULL,
    ADD CONSTRAINT abastecimiento_fecha_hora_coherente
        CHECK (fecha_hora_exacta::date = fecha_hora);

CREATE OR REPLACE FUNCTION completar_instante_abastecimiento() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.fecha_hora_exacta IS NULL THEN
        NEW.fecha_hora_exacta := NEW.fecha_hora::timestamp;
    END IF;
    IF NEW.fecha_hora_exacta::date IS DISTINCT FROM NEW.fecha_hora THEN
        RAISE EXCEPTION 'La fecha y hora deben pertenecer al mismo día operativo'
            USING ERRCODE = '23514', CONSTRAINT = 'abastecimiento_fecha_hora_coherente';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER abastecimiento_instante_coherente
    BEFORE INSERT OR UPDATE OF fecha_hora, fecha_hora_exacta ON abastecimiento_combustible
    FOR EACH ROW EXECUTE FUNCTION completar_instante_abastecimiento();

CREATE INDEX abastecimiento_combustible_instante
    ON abastecimiento_combustible (id_vehiculo, fecha_hora_exacta)
    WHERE estado = 'REGISTRADO';

-- Reconstruye el saldo según el orden real. Un abastecimiento marcado como
-- tanque lleno lleva el saldo a la capacidad, sin sumar nuevamente los galones
-- comprados. Los viajes siguen usando el instante operativo de su fecha.
CREATE OR REPLACE FUNCTION saldo_combustible_hasta(
    p_id_vehiculo integer,
    p_hasta timestamp without time zone,
    p_excluir_viaje integer DEFAULT NULL,
    p_antes_ajuste integer DEFAULT NULL
) RETURNS numeric
LANGUAGE plpgsql VOLATILE AS $$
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

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;
    saldo := apertura.saldo_inicial;

    IF p_antes_ajuste IS NOT NULL THEN
        SELECT a.fecha, a.registrado_en, a.id_ajuste
        INTO ajuste_objetivo
        FROM combustible_ajuste a
        WHERE a.id_ajuste = p_antes_ajuste AND a.id_vehiculo = p_id_vehiculo;
        IF NOT FOUND THEN
            RETURN saldo;
        END IF;
    END IF;

    FOR evento IN
        SELECT e.*
        FROM (
            SELECT a.fecha_hora_exacta AS momento, 1 AS orden, a.id_abastecimiento_combustible AS referencia,
                a.galones AS valor, a.tanque_lleno AS tanque_lleno, v.capacidad_combustible AS capacidad,
                'ABASTECIMIENTO'::text AS tipo
            FROM abastecimiento_combustible a
            JOIN vehiculo v USING (id_vehiculo)
            WHERE a.id_vehiculo = p_id_vehiculo AND a.estado = 'REGISTRADO'
                AND a.fecha_hora_exacta >= apertura.fecha_inicio::timestamp

            UNION ALL

            SELECT CASE WHEN v.fecha_inicio = p_hasta::date THEN p_hasta
                ELSE (v.fecha_inicio + 1)::timestamp - interval '1 microsecond' END, 2, v.id_viaje,
                -cv.galones_estimados, false, NULL::numeric, 'CONSUMO ESTIMADO'::text
            FROM viaje v
            JOIN costo_viaje cv USING (id_viaje)
            WHERE v.id_vehiculo = p_id_vehiculo
                AND (v.estado = 'REGISTRADO' OR v.conservar_costos)
                AND cv.tipo_costo = 'COMBUSTIBLE'
                AND v.fecha_inicio >= apertura.fecha_inicio
                AND (p_excluir_viaje IS NULL OR v.id_viaje <> p_excluir_viaje)

            UNION ALL

            SELECT CASE WHEN a.fecha = p_hasta::date THEN p_hasta
                ELSE (a.fecha + 1)::timestamp - interval '1 microsecond' END, 3, a.id_ajuste,
                a.nivel_real, true, NULL::numeric, 'AJUSTE'::text
            FROM combustible_ajuste a
            WHERE a.id_vehiculo = p_id_vehiculo AND a.anulado_en IS NULL
                AND a.fecha >= apertura.fecha_inicio
                AND (p_antes_ajuste IS NULL OR
                    (a.fecha, a.registrado_en, a.id_ajuste) <
                    (ajuste_objetivo.fecha, ajuste_objetivo.registrado_en, ajuste_objetivo.id_ajuste))
        ) e
        WHERE e.momento <= p_hasta
        ORDER BY e.momento, e.orden, e.referencia
    LOOP
        IF evento.tipo = 'ABASTECIMIENTO' AND evento.tanque_lleno THEN
            -- Mantiene el saldo de filas históricas sin capacidad configurada.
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

-- Los controles de capacidad comparan contra el saldo reconstruido, que ya
-- incorpora los reinicios de tanque lleno y no una suma plana de movimientos.
CREATE OR REPLACE FUNCTION validar_capacidad_combustible_vehiculo() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE saldo numeric;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF NEW.capacidad_combustible IS DISTINCT FROM OLD.capacidad_combustible
       AND EXISTS (SELECT 1 FROM combustible_control WHERE id_vehiculo = NEW.id_vehiculo) THEN
        saldo := saldo_combustible_hasta(
            NEW.id_vehiculo,
            timezone('America/Guayaquil', statement_timestamp())
        );
        IF NEW.capacidad_combustible IS NULL OR NEW.capacidad_combustible < saldo THEN
            RAISE EXCEPTION 'La capacidad del tanque no puede ser menor que el saldo actual ni quedar vacía'
                USING ERRCODE = '23514', CONSTRAINT = 'vehiculo_combustible_saldo';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

COMMIT;
