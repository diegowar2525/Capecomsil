BEGIN;

-- Corrige las consultas ordinarias de saldo, que no traen un ajuste objetivo.
-- La función necesita tener asignado el record antes de referenciar sus campos
-- dentro del filtro de ajustes; de lo contrario PostgreSQL responde SQLSTATE 55000.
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

    SELECT NULL::date AS fecha, NULL::timestamp with time zone AS registrado_en, NULL::integer AS id_ajuste
    INTO ajuste_objetivo;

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
