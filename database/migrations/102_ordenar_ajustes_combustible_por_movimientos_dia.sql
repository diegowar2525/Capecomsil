BEGIN;
-- Reconstruye lecturas históricas en el orden diario que existía al registrarlas.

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
    SELECT NULL::date AS fecha, NULL::timestamp with time zone AS registrado_en,
        NULL::integer AS id_ajuste, NULL::numeric AS movimientos_previos_del_dia
    INTO ajuste_objetivo;

    IF p_antes_ajuste IS NOT NULL THEN
        SELECT a.fecha, a.registrado_en, a.id_ajuste, r.movimientos_previos_del_dia
        INTO ajuste_objetivo
        FROM combustible_ajuste a LEFT JOIN combustible_ajuste_recalculo r USING (id_ajuste)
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
                2, v.id_viaje, -cv.galones_estimados, false, NULL::numeric, 'CONSUMO ESTIMADO'::text
            FROM viaje v JOIN costo_viaje cv USING (id_viaje)
            WHERE v.id_vehiculo = p_id_vehiculo
                AND (v.estado = 'REGISTRADO' OR v.conservar_costos)
                AND cv.tipo_costo = 'COMBUSTIBLE' AND v.fecha_inicio >= apertura.fecha_inicio
                AND (p_excluir_viaje IS NULL OR v.id_viaje <> p_excluir_viaje)
        ), eventos_acumulados AS (
            SELECT e.*, sum(e.valor) OVER (
                PARTITION BY e.momento::date ORDER BY e.momento, e.orden, e.referencia
                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
            ) AS movimiento_acumulado
            FROM eventos_ordinarios e
        ), ajustes_todos AS (
            SELECT a.id_ajuste AS referencia, a.nivel_real AS valor,
                CASE
                    WHEN r.movimientos_previos_del_dia = 0 THEN a.fecha::timestamp
                    ELSE COALESCE((
                        SELECT min(e.momento) + interval '1 microsecond'
                        FROM eventos_acumulados e
                        WHERE e.momento::date = a.fecha
                          AND e.movimiento_acumulado = r.movimientos_previos_del_dia
                    ), (a.fecha + 1)::timestamp - interval '1 microsecond')
                END AS momento
            FROM combustible_ajuste a
            LEFT JOIN combustible_ajuste_recalculo r USING (id_ajuste)
            WHERE a.id_vehiculo = p_id_vehiculo AND a.anulado_en IS NULL
                AND a.fecha >= apertura.fecha_inicio
        ), ajustes AS (
            SELECT a.* FROM ajustes_todos a
            JOIN combustible_ajuste registro ON registro.id_ajuste = a.referencia
            WHERE p_antes_ajuste IS NULL OR
                (registro.fecha, registro.registrado_en, registro.id_ajuste) <
                (ajuste_objetivo.fecha, ajuste_objetivo.registrado_en, ajuste_objetivo.id_ajuste)
        ), objetivo_momento AS (
            SELECT a.momento FROM ajustes_todos a WHERE a.referencia = p_antes_ajuste
        ), eventos AS (
            SELECT e.momento, e.orden, e.referencia, e.valor, e.tanque_lleno, e.capacidad, e.tipo
            FROM eventos_ordinarios e
            UNION ALL
            SELECT a.momento, 0, a.referencia, a.valor, true, NULL::numeric, 'AJUSTE'::text
            FROM ajustes a
        )
        SELECT e.* FROM eventos e
        WHERE e.momento <= p_hasta
          AND (p_antes_ajuste IS NULL OR
               e.momento <= (SELECT momento - interval '1 microsecond' FROM objetivo_momento))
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

