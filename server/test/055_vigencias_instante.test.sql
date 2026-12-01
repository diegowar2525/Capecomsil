-- Ejecutar exclusivamente en una base de ensayo vacía con schema.sql aplicado.
-- psql -v ON_ERROR_STOP=1 -f 055_vigencias_instante.test.sql
BEGIN;
DO $$
DECLARE anterior INTEGER; nueva INTEGER; cierre TIMESTAMP; inicio TIMESTAMP; g INTEGER; g2 INTEGER; terminal_id INTEGER; chofer_id INTEGER; dia DATE; config_rem INTEGER; ruta INTEGER;
BEGIN
    IF EXISTS (SELECT 1 FROM configuracion_viatico) OR EXISTS (SELECT 1 FROM configuracion_combustible)
        OR EXISTS (SELECT 1 FROM configuracion_remuneracion) THEN
        RAISE EXCEPTION 'Prueba diseñada para una base de ensayo sin configuraciones';
    END IF;
    INSERT INTO configuracion_viatico(importe_diario,fecha_inicio,fecha_fin)
        VALUES (10,'2000-01-01','2000-01-31') RETURNING id_configuracion_viatico INTO anterior;
    IF NOT EXISTS (SELECT 1 FROM configuracion_viatico WHERE id_configuracion_viatico=anterior
        AND vigente_hasta='2000-02-01 00:00:00') THEN RAISE EXCEPTION 'Conversión histórica incorrecta'; END IF;
    dia := timezone('America/Guayaquil',clock_timestamp())::date;
    INSERT INTO chofer(nombre,tipo_remuneracion) VALUES ('PRUEBA 055','DIARIO_FIJO') RETURNING id_chofer INTO chofer_id;
    INSERT INTO configuracion_viatico(importe_diario) VALUES (12) RETURNING id_configuracion_viatico INTO anterior;
    INSERT INTO viatico_chofer(id_chofer,id_configuracion_viatico,fecha,importe_diario_aplicado,total)
        VALUES (chofer_id,anterior,dia,12,12);
    PERFORM pg_sleep(0.01);
    INSERT INTO configuracion_viatico(importe_diario) VALUES (15) RETURNING id_configuracion_viatico INTO nueva;
    SELECT vigente_hasta INTO cierre FROM configuracion_viatico WHERE id_configuracion_viatico=anterior;
    SELECT vigente_desde INTO inicio FROM configuracion_viatico WHERE id_configuracion_viatico=nueva;
    IF cierre IS DISTINCT FROM inicio OR cierre IS NULL THEN RAISE EXCEPTION 'Cierre automático incorrecto'; END IF;
    IF (SELECT count(*) FROM configuracion_viatico WHERE vigente_hasta IS NULL)<>1 THEN RAISE EXCEPTION 'Más de una vigencia abierta'; END IF;
    IF NOT EXISTS (SELECT 1 FROM viatico_chofer WHERE id_chofer=chofer_id AND fecha=dia
        AND id_configuracion_viatico=anterior AND total=12) THEN RAISE EXCEPTION 'Se modificó el viático histórico'; END IF;
    IF NOT vigencia_aplica_viaje(inicio,NULL,dia,inicio)
        OR vigencia_aplica_viaje('2000-01-01',inicio,dia,inicio)
        OR NOT vigencia_aplica_viaje(inicio,NULL,dia,NULL) THEN RAISE EXCEPTION 'Límites de vigencia incorrectos'; END IF;
    BEGIN
        INSERT INTO configuracion_viatico(importe_diario,fecha_inicio,fecha_fin) VALUES (20,'2000-01-15','2000-02-05');
        RAISE EXCEPTION 'Se permitió un solapamiento histórico';
    EXCEPTION WHEN exclusion_violation THEN NULL;
    END;
    INSERT INTO configuracion_combustible(consumo_galones_km,precio_por_galon) VALUES (0.1,2);
    PERFORM pg_sleep(0.01);
    INSERT INTO configuracion_combustible(consumo_galones_km,precio_por_galon) VALUES (0.1,3);
    IF (SELECT count(*) FROM configuracion_combustible WHERE vigente_hasta IS NULL)<>1 THEN RAISE EXCEPTION 'Cierre combustible incorrecto'; END IF;
    INSERT INTO configuracion_remuneracion(importe_diario,adicional_dia_especial) VALUES (30,5)
        RETURNING id_configuracion_remuneracion INTO config_rem;
    PERFORM recalcular_remuneracion(chofer_id,dia);
    PERFORM pg_sleep(0.01);
    INSERT INTO configuracion_remuneracion(importe_diario,adicional_dia_especial) VALUES (35,5);
    IF (SELECT count(*) FROM configuracion_remuneracion WHERE vigente_hasta IS NULL)<>1 THEN RAISE EXCEPTION 'Cierre remuneración incorrecto'; END IF;
    PERFORM recalcular_remuneracion(chofer_id,dia);
    IF NOT EXISTS (SELECT 1 FROM remuneracion_chofer WHERE id_chofer=chofer_id AND fecha=dia
        AND id_configuracion_remuneracion=config_rem) THEN RAISE EXCEPTION 'Se cambió la remuneración histórica'; END IF;
    INSERT INTO gasolinera(nombre) VALUES ('PRUEBA 055 A') RETURNING id_gasolinera INTO g;
    INSERT INTO gasolinera(nombre) VALUES ('PRUEBA 055 B') RETURNING id_gasolinera INTO g2;
    INSERT INTO terminal(nombre) VALUES ('PRUEBA 055') RETURNING id_terminal INTO terminal_id;
    INSERT INTO tarifa(id_gasolinera,id_terminal,valor_por_galon) VALUES (g,terminal_id,0.1),(g2,terminal_id,0.2);
    PERFORM pg_sleep(0.01);
    INSERT INTO tarifa(id_gasolinera,id_terminal,valor_por_galon) VALUES (g,terminal_id,0.3);
    IF (SELECT count(*) FROM tarifa WHERE id_gasolinera IN (g,g2) AND vigente_hasta IS NULL)<>2 THEN RAISE EXCEPTION 'Cierre de tarifa por clave incorrecto'; END IF;
    INSERT INTO trayecto(id_terminal_origen,id_gasolinera_destino,kilometros) VALUES (terminal_id,g,100) RETURNING id_trayecto INTO ruta;
    INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe) VALUES (ruta,5);
    PERFORM pg_sleep(0.01);
    INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe) VALUES (ruta,6);
    IF (SELECT count(*) FROM configuracion_peaje_trayecto WHERE id_trayecto=ruta AND vigente_hasta IS NULL)<>1 THEN RAISE EXCEPTION 'Cierre peaje incorrecto'; END IF;
    INSERT INTO modalidad_tarifa_gasolinera(id_gasolinera,modalidad) VALUES (g,'POR_CAPACIDAD');
    IF NOT EXISTS (SELECT 1 FROM modalidad_tarifa_gasolinera WHERE id_gasolinera=g AND modalidad='POR_CAPACIDAD' AND vigente_hasta IS NULL)
        THEN RAISE EXCEPTION 'Cambio de modalidad incorrecto'; END IF;
    INSERT INTO tarifa_capacidad(id_gasolinera,capacidad_galones,valor_por_galon) VALUES (g,4000,0.1),(g,6000,0.2);
    PERFORM pg_sleep(0.01);
    INSERT INTO tarifa_capacidad(id_gasolinera,capacidad_galones,valor_por_galon) VALUES (g,4000,0.3);
    IF (SELECT count(*) FROM tarifa_capacidad WHERE id_gasolinera=g AND vigente_hasta IS NULL)<>2 THEN RAISE EXCEPTION 'Cierre por capacidad incorrecto'; END IF;
    PERFORM set_config('capecomsil.carga_historica','on',true);
    INSERT INTO gasolinera(nombre) VALUES ('PRUEBA 055 HISTORICA') RETURNING id_gasolinera INTO g;
    IF NOT EXISTS (SELECT 1 FROM modalidad_tarifa_gasolinera WHERE id_gasolinera=g
        AND vigente_desde='0001-01-01'::timestamp) THEN RAISE EXCEPTION 'Modo de carga histórica incorrecto'; END IF;
    PERFORM set_config('capecomsil.carga_historica','off',true);
END $$;
ROLLBACK;
