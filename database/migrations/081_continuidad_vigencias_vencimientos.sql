BEGIN;

SELECT pg_advisory_xact_lock(72631, 1);

-- Completar la continuidad tras el último mes operativo de la carga histórica.
-- Cada continuación usa una fila nueva. Las vigencias programadas delimitan su fin.
DO $$
DECLARE
    configuracion record;
    corte constant timestamp := TIMESTAMP '2026-12-01 00:00:00';
    instante constant timestamp := timezone('America/Guayaquil', statement_timestamp());
    particion text;
    elegible text;
    insertadas integer;
BEGIN
    FOR configuracion IN
        SELECT * FROM (VALUES
            ('configuracion_combustible', '', 'consumo_galones_km, precio_por_galon', false),
            ('configuracion_remuneracion', '', 'importe_diario, adicional_dia_especial', false),
            ('configuracion_viatico', '', 'importe_diario', false),
            ('configuracion_peaje_trayecto', 'id_trayecto', 'id_trayecto, importe', false),
            ('configuracion_viatico_trayecto', 'id_trayecto', 'id_trayecto, importe', false),
            ('modalidad_tarifa_gasolinera', 'id_gasolinera', 'id_gasolinera, modalidad', false),
            ('tarifa', 'id_gasolinera, id_terminal', 'id_gasolinera, id_terminal, valor_por_galon, estado', true),
            ('tarifa_capacidad', 'id_gasolinera, capacidad_galones', 'id_gasolinera, capacidad_galones, valor_por_galon, estado', true)
        ) AS tablas(tabla, ambito, columnas, tiene_estado)
    LOOP
        particion := CASE WHEN configuracion.ambito = '' THEN ''
            ELSE 'PARTITION BY ' || configuracion.ambito || ' ' END;
        elegible := CASE WHEN configuracion.tiene_estado THEN 'AND estado' ELSE '' END;

        EXECUTE format(
            'WITH intervalos AS (
                SELECT %1$s, vigente_desde, vigente_hasta,
                    LEAD(vigente_desde) OVER (%2$sORDER BY vigente_desde) AS siguiente_desde
                FROM public.%3$I
            )
            INSERT INTO public.%3$I (%1$s, vigente_desde, vigente_hasta)
            SELECT %1$s, GREATEST(vigente_hasta, $1), siguiente_desde
            FROM intervalos
            WHERE vigente_hasta IS NOT NULL AND vigente_desde <= $2
                AND (siguiente_desde IS NULL OR GREATEST(vigente_hasta, $1) < siguiente_desde) %4$s',
            configuracion.columnas, particion, configuracion.tabla, elegible
        ) USING corte, instante;

        GET DIAGNOSTICS insertadas = ROW_COUNT;
        RAISE NOTICE '%: % continuaciones', configuracion.tabla, insertadas;
    END LOOP;
END;
$$;

-- Regularización puntual de fechas faltantes, sin sustituir las fechas manuales.
ALTER TABLE public.factura DISABLE TRIGGER factura_cliente_guard;
ALTER TABLE public.factura_proveedor DISABLE TRIGGER documento_proveedor_historico_guard;

UPDATE public.factura SET fecha_vencimiento = (fecha_emision + INTERVAL '1 month')::date
WHERE fecha_vencimiento IS NULL;

UPDATE public.factura_proveedor SET fecha_vencimiento = (fecha_emision + INTERVAL '1 month')::date
WHERE fecha_vencimiento IS NULL;

ALTER TABLE public.factura ENABLE TRIGGER factura_cliente_guard;
ALTER TABLE public.factura_proveedor ENABLE TRIGGER documento_proveedor_historico_guard;

COMMIT;
