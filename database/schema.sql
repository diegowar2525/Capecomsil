-- CAPECOMSIL | Esquema base consolidado (PostgreSQL 18)
-- Arquitectura 057. Instalación nueva; NO aplicar sobre una base existente.
-- Datos de instalación incluidos; no contiene viajes ni datos importados de enero.
-- Los cuerpos de funciones y reglas de negocio se conservan.
-- Las referencias entre tablas se crean después de índices y triggers.

SET LOCAL check_function_bodies = false;
SET xmloption = content;

-- ============================================================
-- 01. Extensiones
-- ============================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

COMMENT ON EXTENSION btree_gist IS 'support for indexing common datatypes in GiST';


-- ============================================================
-- 02. Funciones (orden alfabético)
-- ============================================================

CREATE FUNCTION actualizar_nombres_trayectos() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_TABLE_NAME='terminal' THEN
        UPDATE trayecto SET nombre=nombre
        WHERE id_terminal_origen=NEW.id_terminal OR id_terminal_destino=NEW.id_terminal;
    ELSE
        UPDATE trayecto SET nombre=nombre
        WHERE id_gasolinera_origen=NEW.id_gasolinera OR id_gasolinera_destino=NEW.id_gasolinera;
    END IF;
    RETURN NEW;
END $$;

CREATE FUNCTION anular_resoluciones_factura() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
 IF NEW.estado='ANULADA' AND OLD.estado<>'ANULADA' THEN
  IF EXISTS(SELECT 1 FROM abastecimiento_factura af JOIN abastecimiento_combustible a USING(id_abastecimiento_combustible)
   WHERE af.id_factura_proveedor=NEW.id_factura_proveedor AND a.estado='REGISTRADO') THEN
   RAISE EXCEPTION 'Anule primero el abastecimiento asociado' USING ERRCODE='23514'; END IF;
  UPDATE costo_resolucion SET estado='ANULADA',fecha_anulacion=CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil',
   motivo_anulacion=NEW.motivo_anulacion WHERE id_factura_proveedor=NEW.id_factura_proveedor AND estado='VIGENTE';
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION asignar_banco_cobro() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE entidad banco%ROWTYPE;
BEGIN
    -- Compatibilidad con importaciones históricas que proporcionan el nombre.
    IF NEW.id_banco IS NULL AND nullif(btrim(NEW.banco), '') IS NOT NULL THEN
        INSERT INTO banco(nombre) VALUES (regexp_replace(btrim(NEW.banco), '\s+', ' ', 'g'))
        ON CONFLICT DO NOTHING;
        SELECT * INTO entidad FROM banco
        WHERE lower(regexp_replace(btrim(nombre), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(NEW.banco), '\s+', ' ', 'g')) FOR SHARE;
        NEW.id_banco := entidad.id_banco;
    ELSIF NEW.id_banco IS NOT NULL THEN
        SELECT * INTO entidad FROM banco WHERE id_banco=NEW.id_banco FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Banco inexistente' USING ERRCODE='23503', CONSTRAINT='pago_id_banco_fkey';
        END IF;
    ELSE
        NEW.banco := NULL;
        RETURN NEW;
    END IF;
    IF NOT entidad.estado THEN
        RAISE EXCEPTION 'Banco inactivo' USING ERRCODE='23514', CONSTRAINT='banco_activo';
    END IF;
    NEW.banco := entidad.nombre;
    RETURN NEW;
END $$;

CREATE FUNCTION bloquear_producto_historial() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM 1 FROM producto WHERE id_producto = NEW.id_producto FOR UPDATE;
    RETURN NEW;
END;
$$;

CREATE FUNCTION bloquear_recorrido_viaje() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP <> 'INSERT' THEN
        PERFORM 1 FROM viaje WHERE id_viaje = OLD.id_viaje FOR UPDATE;
    END IF;
    IF TG_OP <> 'DELETE' THEN
        PERFORM 1 FROM viaje WHERE id_viaje = NEW.id_viaje FOR UPDATE;
        RETURN NEW;
    END IF;
    RETURN OLD;
END;
$$;

CREATE FUNCTION copiar_trayecto_viaje() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE seleccionado trayecto%ROWTYPE;
BEGIN
    IF TG_OP = 'INSERT' OR NEW.id_trayecto IS DISTINCT FROM OLD.id_trayecto THEN
        SELECT * INTO seleccionado FROM trayecto WHERE id_trayecto=NEW.id_trayecto FOR SHARE;
        IF FOUND THEN
            IF NOT seleccionado.estado THEN
                RAISE EXCEPTION 'El trayecto está inactivo'
                    USING ERRCODE='23514', CONSTRAINT='trayecto_activo';
            END IF;
            NEW.kilometros := seleccionado.kilometros;
        END IF;
    ELSIF NEW.kilometros IS DISTINCT FROM OLD.kilometros THEN
        RAISE EXCEPTION 'Los kilómetros históricos no se modifican manualmente'
            USING ERRCODE='23514', CONSTRAINT='tramo_kilometros_historial';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION desvincular_foto_catalogo() RETURNS trigger
    LANGUAGE plpgsql
    AS $_$
DECLARE
    columna TEXT;
    identificador INTEGER;
BEGIN
    CASE TG_TABLE_NAME
        WHEN 'chofer' THEN columna := 'id_chofer'; identificador := OLD.id_chofer;
        WHEN 'vehiculo' THEN columna := 'id_vehiculo'; identificador := OLD.id_vehiculo;
        WHEN 'producto' THEN columna := 'id_producto'; identificador := OLD.id_producto;
        ELSE RAISE EXCEPTION 'Catálogo de fotos no admitido';
    END CASE;
    IF TG_OP = 'DELETE' OR NEW.imagen_url IS DISTINCT FROM OLD.imagen_url THEN
        EXECUTE format(
            'INSERT INTO archivo_borrado_pendiente(clave)
             SELECT clave FROM catalogo_foto WHERE %I = $1
             ON CONFLICT (clave) DO UPDATE SET disponible_desde = clock_timestamp()', columna)
        USING identificador;
        EXECUTE format('DELETE FROM catalogo_foto WHERE %I = $1', columna) USING identificador;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$_$;

CREATE FUNCTION desvincular_foto_usuario() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'DELETE' OR NEW.imagen_url IS DISTINCT FROM OLD.imagen_url THEN
        INSERT INTO archivo_borrado_pendiente(clave)
        SELECT clave FROM usuario_foto WHERE id_usuario = OLD.id_usuario
        ON CONFLICT (clave) DO UPDATE SET disponible_desde = clock_timestamp();
        DELETE FROM usuario_foto WHERE id_usuario = OLD.id_usuario;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION generar_nombre_trayecto() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE origen text; destino text;
BEGIN
    SELECT nombre INTO origen FROM terminal WHERE id_terminal=NEW.id_terminal_origen;
    IF NEW.id_gasolinera_origen IS NOT NULL THEN
        SELECT nombre INTO origen FROM gasolinera WHERE id_gasolinera=NEW.id_gasolinera_origen;
    END IF;
    SELECT nombre INTO destino FROM terminal WHERE id_terminal=NEW.id_terminal_destino;
    IF NEW.id_gasolinera_destino IS NOT NULL THEN
        SELECT nombre INTO destino FROM gasolinera WHERE id_gasolinera=NEW.id_gasolinera_destino;
    END IF;
    IF origen IS NULL OR destino IS NULL THEN
        RAISE EXCEPTION 'El terminal o la gasolinera del trayecto no existe'
            USING ERRCODE = '23503', TABLE = 'trayecto';
    END IF;
    NEW.nombre := btrim(origen) || ' → ' || btrim(destino);
    RETURN NEW;
END $$;

CREATE FUNCTION gestionar_vigencia_instante() RETURNS trigger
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
END $_$;

CREATE FUNCTION impedir_detalle_historico() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor AND historico) THEN
  RAISE EXCEPTION 'Un documento histórico no admite detalles inventados ni recepciones' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION iniciar_modalidad_gasolinera() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE FUNCTION instante_costo_diario(p_chofer integer, p_fecha date) RETURNS timestamp without time zone
    LANGUAGE sql
    AS $$
 SELECT COALESCE((SELECT min(instante_configuracion) FROM viaje
 WHERE id_chofer=p_chofer AND fecha_inicio=p_fecha AND (estado='REGISTRADO' OR conservar_costos)),instante_para_fecha(p_fecha));
$$;

CREATE FUNCTION instante_para_fecha(p_fecha date) RETURNS timestamp without time zone
    LANGUAGE sql
    AS $$
    SELECT CASE WHEN p_fecha=timezone('America/Guayaquil',clock_timestamp())::date
        THEN timezone('America/Guayaquil',clock_timestamp())
        ELSE (p_fecha+1)::timestamp-interval '1 microsecond' END;
$$;

CREATE FUNCTION kilometraje_vehiculo(p_vehiculo integer, p_hasta timestamp without time zone) RETURNS numeric
    LANGUAGE sql STABLE
    AS $$
    SELECT CASE WHEN v.fecha_inicio_control_km IS NULL OR p_hasta::date<v.fecha_inicio_control_km::date THEN NULL
        ELSE v.kilometraje_base + COALESCE((SELECT SUM(t.kilometros)
            FROM viaje j JOIN tramo_viaje t USING(id_viaje)
            WHERE j.id_vehiculo=v.id_vehiculo AND j.estado='REGISTRADO'
                AND j.fecha_inicio>=v.fecha_inicio_control_km::date AND j.fecha_inicio<=p_hasta::date),0) END
    FROM vehiculo v WHERE v.id_vehiculo=p_vehiculo;
$$;

CREATE FUNCTION liberar_liquidaciones_factura() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    UPDATE factura_liquidacion SET vigente=false WHERE id_factura=NEW.id_factura AND vigente;
    RETURN NEW;
END;
$$;

CREATE FUNCTION preparar_instante_configuracion_viaje() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE FUNCTION preparar_modalidad_entrega() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE FUNCTION proteger_cobro_cliente() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE f factura%ROWTYPE; cobrado NUMERIC;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Los cobros se anulan, no se eliminan' USING ERRCODE='23514', CONSTRAINT='cobro_cliente_historial';
    END IF;
    SELECT * INTO f FROM factura WHERE id_factura=NEW.id_factura FOR UPDATE;
    IF TG_OP='INSERT' THEN
        SELECT COALESCE(sum(monto),0) INTO cobrado FROM pago WHERE id_factura=NEW.id_factura AND estado='REGISTRADO';
        IF f.estado IS DISTINCT FROM 'REGISTRADA' OR NEW.estado<>'REGISTRADO' OR NEW.monto>f.valor_neto-f.importe_pagado_previo-cobrado OR NEW.fecha_pago<f.fecha_emision OR (f.historico AND NEW.fecha_pago<f.fecha_corte)
            OR NEW.fecha_anulacion IS NOT NULL OR NEW.motivo_anulacion IS NOT NULL OR NEW.id_usuario_anulacion IS NOT NULL THEN
            RAISE EXCEPTION 'Revise el saldo, la fecha y el estado de la factura' USING ERRCODE='23514', CONSTRAINT='cobro_cliente_saldo';
        END IF;
    ELSIF OLD.estado<>'REGISTRADO' OR NEW.estado<>'ANULADO' OR NEW.fecha_anulacion IS NULL OR NULLIF(btrim(NEW.motivo_anulacion),'') IS NULL
        OR (to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) IS DISTINCT FROM
           (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) THEN
        RAISE EXCEPTION 'El cobro solo admite anulación con motivo' USING ERRCODE='23514', CONSTRAINT='cobro_cliente_historial';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION proteger_configuracion_costos() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE FUNCTION proteger_configuracion_remuneracion() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE FUNCTION proteger_costo_sin_incurrir() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF EXISTS(SELECT 1 FROM viaje WHERE id_viaje=NEW.id_viaje AND estado='ANULADO' AND NOT conservar_costos) THEN
  RAISE EXCEPTION 'El viaje fue declarado sin costos' USING ERRCODE='23514',CONSTRAINT='viaje_costos_documentados';
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION proteger_costos_anulacion() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF NEW.estado='REGISTRADO' AND NOT NEW.conservar_costos THEN
  RAISE EXCEPTION 'Un viaje registrado conserva sus costos' USING ERRCODE='23514';
 END IF;
 IF NEW.estado='ANULADO' AND NOT NEW.conservar_costos AND (
 EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_viaje=NEW.id_viaje AND r.estado='VIGENTE') OR
 (EXISTS(SELECT 1 FROM viatico_chofer vc JOIN costo_resolucion r USING(id_viatico_chofer)
 WHERE vc.id_chofer=NEW.id_chofer AND vc.fecha=NEW.fecha_inicio AND r.estado='VIGENTE')
 AND NOT EXISTS(SELECT 1 FROM viaje v WHERE v.id_viaje<>NEW.id_viaje AND v.id_chofer=NEW.id_chofer
 AND v.fecha_inicio=NEW.fecha_inicio AND (v.estado='REGISTRADO' OR v.conservar_costos)))) THEN
  RAISE EXCEPTION 'Corrija las resoluciones y documentos vigentes antes de retirar los costos'
  USING ERRCODE='23514',CONSTRAINT='viaje_costos_documentados';
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION proteger_documento_proveedor_historico() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
 IF TG_OP='DELETE' THEN
   IF OLD.historico THEN RAISE EXCEPTION 'El documento histórico se conserva' USING ERRCODE='23514'; END IF;
   RETURN OLD;
 END IF;
 IF OLD.historico OR NEW.historico THEN
   IF (to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) IS DISTINCT FROM
      (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) OR
      OLD.estado<>'REGISTRADA' OR NEW.estado<>'ANULADA' OR OLD.importe_pagado_previo>0 OR
      NEW.fecha_anulacion IS NULL OR NULLIF(btrim(NEW.motivo_anulacion),'') IS NULL OR
      EXISTS(SELECT 1 FROM pago_proveedor WHERE id_factura_proveedor=OLD.id_factura_proveedor AND estado='REGISTRADO') THEN
       RAISE EXCEPTION 'Documento histórico inmutable o con pagos previos/vigentes' USING ERRCODE='23514';
   END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION proteger_empresa_gasolinera() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF NEW.id_empresa IS DISTINCT FROM OLD.id_empresa AND EXISTS(
        SELECT 1 FROM liquidacion l JOIN factura_liquidacion fl USING(id_liquidacion) WHERE l.id_gasolinera=OLD.id_gasolinera
    ) THEN
        RAISE EXCEPTION 'No se puede cambiar la empresa de una gasolinera ya facturada' USING ERRCODE='23514',CONSTRAINT='gasolinera_empresa_facturada';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION proteger_estimacion_resuelta() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
 IF OLD.tipo_costo='PEAJE' AND EXISTS(SELECT 1 FROM costo_resolucion WHERE id_viaje=OLD.id_viaje AND estado='VIGENTE')
 AND NOT EXISTS(SELECT 1 FROM costo_viaje WHERE id_viaje=OLD.id_viaje AND tipo_costo='PEAJE') THEN
  RAISE EXCEPTION 'No se puede eliminar el costo respaldado por una resolución vigente'
  USING ERRCODE='23514',CONSTRAINT='costo_resuelto_protegido';
 END IF;
 RETURN NULL;
END $$;

CREATE FUNCTION proteger_factura_cliente() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Las facturas se anulan, no se eliminan' USING ERRCODE='23514', CONSTRAINT='factura_cliente_historial';
    END IF;
    IF TG_OP='INSERT' AND NEW.importe_ajuste_cierre <> 0 THEN
        RAISE EXCEPTION 'El ajuste se registra después de emitir la factura' USING ERRCODE='23514', CONSTRAINT='factura_ajuste_cierre_check';
    END IF;
    IF TG_OP='UPDATE' AND OLD.estado='REGISTRADA' AND OLD.importe_ajuste_cierre=0
        AND NEW.importe_ajuste_cierre > 0
        AND (to_jsonb(NEW)-ARRAY['importe_ajuste_cierre','fecha_ajuste_cierre','motivo_ajuste_cierre','usuario_ajuste_cierre']) IS NOT DISTINCT FROM
            (to_jsonb(OLD)-ARRAY['importe_ajuste_cierre','fecha_ajuste_cierre','motivo_ajuste_cierre','usuario_ajuste_cierre']) THEN
        IF NEW.importe_ajuste_cierre <> OLD.valor_neto - OLD.importe_pagado_previo -
            COALESCE((SELECT SUM(monto) FROM pago WHERE id_factura=OLD.id_factura AND estado='REGISTRADO'),0) THEN
            RAISE EXCEPTION 'El ajuste debe coincidir con el saldo pendiente' USING ERRCODE='23514', CONSTRAINT='factura_ajuste_cierre_check';
        END IF;
        RETURN NEW;
    END IF;
    IF TG_OP='INSERT' AND NEW.historico THEN
        IF NEW.estado NOT IN ('REGISTRADA','ANULADA') OR
           (NEW.estado='ANULADA' AND (NULLIF(btrim(NEW.motivo_anulacion),'') IS NULL OR NEW.importe_pagado_previo<>0)) THEN
            RAISE EXCEPTION 'Estado histórico inválido' USING ERRCODE='23514';
        END IF;
        RETURN NEW;
    END IF;
    IF TG_OP='INSERT' THEN
        IF NEW.estado<>'REGISTRADA' OR NEW.fecha_anulacion IS NOT NULL OR NEW.motivo_anulacion IS NOT NULL
           OR NEW.id_usuario_anulacion IS NOT NULL OR NOT EXISTS(SELECT 1 FROM empresa WHERE id_empresa=NEW.id_empresa AND estado) THEN
            RAISE EXCEPTION 'Empresa o estado inválido' USING ERRCODE='23514',CONSTRAINT='factura_cliente_empresa';
        END IF;
    ELSE
        IF OLD.estado<>'REGISTRADA' OR NEW.estado<>'ANULADA' OR NEW.fecha_anulacion IS NULL OR NULLIF(btrim(NEW.motivo_anulacion),'') IS NULL
            OR (to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) IS DISTINCT FROM
               (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) THEN
            RAISE EXCEPTION 'La factura solo admite anulación con motivo' USING ERRCODE='23514', CONSTRAINT='factura_cliente_historial';
        END IF;
        IF OLD.importe_pagado_previo>0 OR EXISTS(SELECT 1 FROM pago WHERE id_factura=OLD.id_factura AND estado='REGISTRADO') THEN
            RAISE EXCEPTION 'La factura tiene cobros vigentes' USING ERRCODE='23514', CONSTRAINT='factura_cliente_cobros';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION proteger_factura_liquidacion() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE f factura%ROWTYPE; l liquidacion%ROWTYPE; empresa_id integer;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Las asociaciones se conservan' USING ERRCODE='23514',CONSTRAINT='factura_cliente_historial';
    END IF;
    SELECT * INTO f FROM factura WHERE id_factura=NEW.id_factura FOR UPDATE;
    IF TG_OP='UPDATE' THEN
        IF OLD.id_factura<>NEW.id_factura OR OLD.id_liquidacion<>NEW.id_liquidacion OR NOT OLD.vigente
            OR NEW.vigente OR f.estado<>'ANULADA' THEN
            RAISE EXCEPTION 'Asociación inmutable' USING ERRCODE='23514',CONSTRAINT='factura_cliente_historial';
        END IF;
    ELSE
        SELECT * INTO l FROM liquidacion WHERE id_liquidacion=NEW.id_liquidacion FOR UPDATE;
        SELECT id_empresa INTO empresa_id FROM gasolinera WHERE id_gasolinera=l.id_gasolinera FOR SHARE;
        IF f.estado IS DISTINCT FROM 'REGISTRADA' OR l.estado IS DISTINCT FROM 'CONFIRMADA'
           OR empresa_id IS DISTINCT FROM f.id_empresa OR NOT NEW.vigente THEN
            RAISE EXCEPTION 'Las liquidaciones deben estar confirmadas y pertenecer a la empresa' USING ERRCODE='23514',CONSTRAINT='factura_cliente_liquidacion';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION proteger_factura_mantenimiento() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE f factura_proveedor%ROWTYPE;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='UPDATE' AND NEW.id_factura_proveedor IS DISTINCT FROM OLD.id_factura_proveedor THEN
        RAISE EXCEPTION 'La vía de pago no se cambia después de registrar' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_via';
    END IF;
    IF TG_OP='INSERT' AND NEW.id_factura_proveedor IS NOT NULL THEN
        SELECT * INTO f FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor FOR UPDATE;
        IF f.estado IS DISTINCT FROM 'REGISTRADA' OR f.id_proveedor IS DISTINCT FROM NEW.id_proveedor OR f.total<>NEW.monto THEN
            RAISE EXCEPTION 'La factura debe corresponder al proveedor y al importe completo del taller' USING ERRCODE='23514',CONSTRAINT='mantenimiento_factura_datos';
        END IF;
        IF EXISTS(SELECT 1 FROM pago_proveedor WHERE id_factura_proveedor=f.id_factura_proveedor AND estado='REGISTRADO' AND fecha_pago<NEW.fecha_inicio::date) THEN
            RAISE EXCEPTION 'La factura tiene pagos anteriores al trabajo' USING ERRCODE='23514',CONSTRAINT='mantenimiento_factura_datos';
        END IF;
    END IF;
    IF NEW.estado='ANULADO' AND (EXISTS(SELECT 1 FROM mantenimiento_pago WHERE id_mantenimiento=NEW.id_mantenimiento AND estado='REGISTRADO')
        OR EXISTS(SELECT 1 FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor AND estado<>'ANULADA')) THEN
        RAISE EXCEPTION 'Anule primero los pagos y la factura asociados' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pagado';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION proteger_feriado() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF (TG_OP <> 'INSERT' AND EXISTS (SELECT 1 FROM remuneracion_chofer WHERE fecha=OLD.fecha))
        OR (TG_OP <> 'DELETE' AND EXISTS (SELECT 1 FROM remuneracion_chofer WHERE fecha=NEW.fecha)) THEN
        RAISE EXCEPTION 'No se puede cambiar un feriado después de generar remuneraciones para esa fecha'
            USING ERRCODE='23514', CONSTRAINT='remuneracion_historial';
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION proteger_historial_modalidad() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE FUNCTION proteger_historial_tarifa() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE FUNCTION proteger_historial_tarifa_capacidad() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE FUNCTION proteger_historial_trayecto() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF (NEW.id_terminal_origen IS DISTINCT FROM OLD.id_terminal_origen
        OR NEW.id_gasolinera_origen IS DISTINCT FROM OLD.id_gasolinera_origen
        OR NEW.id_terminal_destino IS DISTINCT FROM OLD.id_terminal_destino
        OR NEW.id_gasolinera_destino IS DISTINCT FROM OLD.id_gasolinera_destino)
        AND EXISTS (SELECT 1 FROM tramo_viaje WHERE id_trayecto=OLD.id_trayecto) THEN
        RAISE EXCEPTION 'No se pueden cambiar las ubicaciones de un trayecto utilizado'
            USING ERRCODE='23514', CONSTRAINT='trayecto_historial';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION proteger_liquidacion() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='INSERT' THEN
        IF NEW.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Una liquidación debe crearse en borrador' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
        END IF;
        RETURN NEW;
    END IF;
    IF TG_OP='DELETE' THEN
        IF OLD.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Solo se eliminan borradores' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
        END IF;
        RETURN OLD;
    END IF;
    IF OLD.estado='ANULADA' OR
        (NEW.estado<>OLD.estado AND NOT (
            (OLD.estado='BORRADOR' AND NEW.estado='PREPARADA') OR
            (OLD.estado='PREPARADA' AND NEW.estado IN ('BORRADOR','CONFIRMADA','ANULADA')) OR
            (OLD.estado='CONFIRMADA' AND NEW.estado='ANULADA'))) THEN
        RAISE EXCEPTION 'Transición de liquidación no permitida' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
    END IF;
    IF NEW.estado<>OLD.estado AND NEW.version<>OLD.version+1 THEN
        RAISE EXCEPTION 'La transición debe incrementar la versión' USING ERRCODE='23514',CONSTRAINT='liquidacion_version';
    END IF;
    IF OLD.estado<>'BORRADOR' AND NEW.estado=OLD.estado AND NEW.version<>OLD.version THEN
        RAISE EXCEPTION 'La versión solo cambia al transicionar' USING ERRCODE='23514',CONSTRAINT='liquidacion_version';
    END IF;
    IF OLD.estado='PREPARADA' AND NEW.estado='BORRADOR' THEN
        IF (to_jsonb(NEW)-ARRAY['estado','fecha_envio','version']) IS DISTINCT FROM
           (to_jsonb(OLD)-ARRAY['estado','fecha_envio','version']) THEN
            RAISE EXCEPTION 'La reapertura solo cambia el estado y la fecha de preparación' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
        END IF;
    END IF;
    IF OLD.estado<>'BORRADOR' AND NEW.estado<>'BORRADOR' AND
        ((to_jsonb(NEW)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion','version'])
        IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion','version'])
        OR (OLD.fecha_confirmacion IS NOT NULL AND NEW.fecha_confirmacion IS DISTINCT FROM OLD.fecha_confirmacion)) THEN
        RAISE EXCEPTION 'Una liquidación preparada conserva sus datos e importes' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
    END IF;
    IF NEW.estado='ANULADA' AND EXISTS(SELECT 1 FROM factura_liquidacion WHERE id_liquidacion=OLD.id_liquidacion AND vigente) THEN
        RAISE EXCEPTION 'No se puede anular una liquidación con factura asociada' USING ERRCODE='23514',CONSTRAINT='liquidacion_facturada';
    END IF;
    IF NEW.estado<>'ANULADA' AND EXISTS (
        SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
        JOIN viaje v USING(id_viaje)
        WHERE dl.id_liquidacion=NEW.id_liquidacion AND (v.estado<>'REGISTRADO'
            OR d.id_gasolinera<>NEW.id_gasolinera OR v.fecha_inicio::date NOT BETWEEN NEW.periodo_inicio AND NEW.periodo_fin)
    ) THEN
        RAISE EXCEPTION 'Las entregas no corresponden a la gasolinera o período de la liquidación'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega';
    END IF;
    IF NEW.estado='PREPARADA' AND OLD.estado='BORRADOR' THEN
        IF NOT EXISTS (SELECT 1 FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR EXISTS (SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
                WHERE dl.id_liquidacion=NEW.id_liquidacion AND
                (dl.galones,dl.tarifa_aplicada,dl.valor_transporte) IS DISTINCT FROM (d.galones,d.tarifa_aplicada,d.valor_transporte))
            OR NEW.total_galones<>(SELECT sum(galones) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.valor_transporte<>(SELECT sum(valor_transporte) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.total_liquidacion<>NEW.valor_transporte-NEW.retencion+NEW.recargo THEN
            RAISE EXCEPTION 'Revise las entregas y los totales antes de preparar la liquidación'
                USING ERRCODE='23514',CONSTRAINT='liquidacion_totales';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION proteger_material_consumido() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF (NEW.origen_producto IS DISTINCT FROM OLD.origen_producto
        OR NEW.id_producto IS DISTINCT FROM OLD.id_producto OR NEW.cantidad IS DISTINCT FROM OLD.cantidad)
        AND EXISTS (SELECT 1 FROM movimiento_inventario WHERE id_detalle_mantenimiento = OLD.id_detalle_mantenimiento) THEN
        RAISE EXCEPTION 'No se puede modificar un material que ya generó movimientos'
            USING ERRCODE = '23514', CONSTRAINT = 'material_historial';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION proteger_pago_directo_mantenimiento() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE m mantenimiento%ROWTYPE; pagado numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 SELECT * INTO m FROM mantenimiento WHERE id_mantenimiento=NEW.id_mantenimiento FOR UPDATE;
 IF TG_OP='UPDATE' AND ((to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) IS DISTINCT FROM
 (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) OR OLD.estado='ANULADO') THEN
 RAISE EXCEPTION 'Un pago conserva su historial' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_historial'; END IF;
 IF NEW.estado='REGISTRADO' THEN
  IF m.estado<>'REGISTRADO' OR m.id_factura_proveedor IS NOT NULL OR NEW.fecha<m.fecha_inicio::date THEN
   RAISE EXCEPTION 'Pago directo incompatible con el mantenimiento' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_via'; END IF;
  SELECT COALESCE(sum(monto),0) INTO pagado FROM pago_mantenimiento_directo WHERE id_mantenimiento=m.id_mantenimiento
   AND estado='REGISTRADO' AND id_pago_mantenimiento<>NEW.id_pago_mantenimiento;
  IF pagado+NEW.monto>m.monto THEN RAISE EXCEPTION 'El pago supera el saldo' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_saldo'; END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION proteger_resolucion_viaje_anulado() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF NEW.estado='VIGENTE' AND EXISTS(SELECT 1 FROM viaje WHERE id_viaje=NEW.id_viaje
 AND estado='ANULADO' AND NOT conservar_costos) THEN
  RAISE EXCEPTION 'El viaje fue declarado sin costos' USING ERRCODE='23514',CONSTRAINT='viaje_costos_documentados';
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION proteger_tipo_categoria() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.es_llanta IS DISTINCT FROM OLD.es_llanta
        AND EXISTS (SELECT 1 FROM producto WHERE id_categoria = OLD.id_categoria) THEN
        RAISE EXCEPTION 'No se puede cambiar es_llanta en una categoría con productos'
            USING ERRCODE = '23514', CONSTRAINT = 'categoria_tipo_historial';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION recalcular_periodo_laboral() RETURNS trigger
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

CREATE FUNCTION recalcular_remuneracion(p_chofer integer, p_fecha date) RETURNS integer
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

CREATE FUNCTION reconciliar_cumplimientos_viaje() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE vehiculos INTEGER[]; control TIMESTAMP;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_TABLE_NAME='viaje' THEN
        IF TG_OP='DELETE' THEN vehiculos := ARRAY[OLD.id_vehiculo];
        ELSIF TG_OP='INSERT' THEN vehiculos := ARRAY[NEW.id_vehiculo];
        ELSE vehiculos := ARRAY[OLD.id_vehiculo,NEW.id_vehiculo]; END IF;
    ELSE
        IF TG_OP='INSERT' THEN
            SELECT ARRAY[id_vehiculo] INTO vehiculos FROM viaje WHERE id_viaje=NEW.id_viaje;
        ELSIF TG_OP='DELETE' THEN
            SELECT ARRAY[id_vehiculo] INTO vehiculos FROM viaje WHERE id_viaje=OLD.id_viaje;
        ELSE
            SELECT array_agg(DISTINCT id_vehiculo) INTO vehiculos FROM viaje WHERE id_viaje IN (OLD.id_viaje,NEW.id_viaje);
        END IF;
    END IF;
    UPDATE cumplimiento_plan_mantenimiento c SET kilometraje_aplicado=kilometraje_vehiculo(m.id_vehiculo,m.fecha_inicio)
    FROM mantenimiento m WHERE c.id_mantenimiento=m.id_mantenimiento AND m.id_vehiculo=ANY(vehiculos)
        AND m.estado='REGISTRADO'
        AND c.kilometraje_aplicado IS DISTINCT FROM kilometraje_vehiculo(m.id_vehiculo,m.fecha_inicio);
    RETURN NULL;
END;
$$;

CREATE FUNCTION revocar_sesiones_usuario() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF (OLD.activo AND NOT NEW.activo) OR NEW.password_hash IS DISTINCT FROM OLD.password_hash THEN
        UPDATE sesion SET fecha_revocacion = clock_timestamp()
        WHERE id_usuario = NEW.id_usuario AND fecha_revocacion IS NULL;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION sincronizar_vigencia_peaje() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.vigente_desde IS NULL THEN NEW.vigente_desde := NEW.fecha_inicio::timestamp; END IF;
    IF TG_OP = 'INSERT' AND NEW.vigente_hasta IS NULL AND NEW.fecha_fin IS NOT NULL THEN
        NEW.vigente_hasta := (NEW.fecha_fin + 1)::timestamp;
    END IF;
    RETURN NEW;
END $$;

CREATE FUNCTION validar_capacidad_combustible_vehiculo() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE saldo numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF NEW.capacidad_combustible IS DISTINCT FROM OLD.capacidad_combustible
    AND EXISTS(SELECT 1 FROM combustible_control WHERE id_vehiculo=NEW.id_vehiculo) THEN
  SELECT COALESCE(sum(galones),0) INTO saldo FROM combustible_movimiento
   WHERE id_vehiculo=NEW.id_vehiculo AND fecha<=(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date;
  IF NEW.capacidad_combustible IS NULL OR NEW.capacidad_combustible<saldo THEN
   RAISE EXCEPTION 'La capacidad del tanque no puede ser menor que el saldo actual ni quedar vacía'
    USING ERRCODE='23514',CONSTRAINT='vehiculo_combustible_saldo';
  END IF;
 END IF;
 RETURN NEW;
END; $$;

CREATE FUNCTION validar_chofer_habitual() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE activo boolean;
BEGIN
 IF NEW.id_chofer_habitual IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.id_chofer_habitual IS NOT DISTINCT FROM OLD.id_chofer_habitual THEN RETURN NEW; END IF;
 END IF;
 SELECT estado INTO activo FROM chofer WHERE id_chofer=NEW.id_chofer_habitual FOR SHARE;
 IF FOUND AND NOT activo THEN
  RAISE EXCEPTION 'El chofer habitual debe estar activo'
   USING ERRCODE='23514',CONSTRAINT='vehiculo_chofer_habitual_activo';
 END IF;
 RETURN NEW;
END; $$;

CREATE FUNCTION validar_condicion_llanta() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE requiere BOOLEAN;
BEGIN
    SELECT es_llanta INTO requiere FROM categoria_producto WHERE id_categoria = NEW.id_categoria FOR SHARE;
    IF (requiere AND NEW.condicion_llanta IS NULL)
        OR (NOT requiere AND NEW.condicion_llanta IS NOT NULL) THEN
        RAISE EXCEPTION 'La condición NUEVA o REENCAUCHADA corresponde únicamente a productos de categoría llanta'
            USING ERRCODE = '23514', CONSTRAINT = 'producto_condicion_categoria';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.condicion_llanta IS DISTINCT FROM OLD.condicion_llanta
        OR NEW.medida IS DISTINCT FROM OLD.medida) AND (
        EXISTS (SELECT 1 FROM movimiento_inventario WHERE id_producto = OLD.id_producto)
        OR EXISTS (SELECT 1 FROM detalle_factura_proveedor WHERE id_producto = OLD.id_producto)
        OR EXISTS (SELECT 1 FROM detalle_mantenimiento WHERE id_producto = OLD.id_producto)
    ) THEN
        RAISE EXCEPTION 'No se puede cambiar medida o condición de un producto con historial'
            USING ERRCODE = '23514', CONSTRAINT = 'producto_presentacion_historial';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION validar_cumplimiento_mantenimiento() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE m mantenimiento%ROWTYPE; p plan_mantenimiento_vehiculo%ROWTYPE; km NUMERIC;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT * INTO m FROM mantenimiento WHERE id_mantenimiento=NEW.id_mantenimiento FOR SHARE;
    SELECT * INTO p FROM plan_mantenimiento_vehiculo
        WHERE id_plan_mantenimiento_vehiculo=NEW.id_plan_mantenimiento_vehiculo FOR SHARE;
    IF m.id_mantenimiento IS NULL OR p.id_plan_mantenimiento_vehiculo IS NULL THEN
        RAISE EXCEPTION 'Mantenimiento o plan inexistente'
            USING ERRCODE='23514', CONSTRAINT='seguimiento_referencia_invalida';
    END IF;
    IF TG_OP='INSERT' OR NEW.id_mantenimiento<>OLD.id_mantenimiento
        OR NEW.id_plan_mantenimiento_vehiculo<>OLD.id_plan_mantenimiento_vehiculo THEN
        IF m.estado<>'REGISTRADO' OR m.clase<>'PREVENTIVO' OR NOT p.estado OR m.id_vehiculo<>p.id_vehiculo THEN
            RAISE EXCEPTION 'El cumplimiento requiere un mantenimiento preventivo registrado y un plan activo del mismo vehículo'
                USING ERRCODE='23514', CONSTRAINT='seguimiento_cumplimiento_invalido';
        END IF;
    END IF;
    km := kilometraje_vehiculo(m.id_vehiculo,m.fecha_inicio);
    IF km IS NULL THEN
        RAISE EXCEPTION 'Configure el kilometraje base y un inicio de control anterior al mantenimiento'
            USING ERRCODE='23514', CONSTRAINT='seguimiento_sin_control';
    END IF;
    NEW.kilometraje_aplicado := km;
    RETURN NEW;
END;
$$;

CREATE FUNCTION validar_detalle_liquidacion() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE cab liquidacion%ROWTYPE; entrega RECORD;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP<>'INSERT' THEN
        SELECT * INTO cab FROM liquidacion WHERE id_liquidacion=OLD.id_liquidacion FOR UPDATE;
        IF cab.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Los detalles de una liquidación preparada o anulada conservan su historial'
                USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
        END IF;
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    SELECT * INTO cab FROM liquidacion WHERE id_liquidacion=NEW.id_liquidacion FOR UPDATE;
    IF NOT FOUND OR cab.estado<>'BORRADOR' THEN
        RAISE EXCEPTION 'Solo se agregan o modifican detalles de liquidaciones en borrador'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_borrador';
    END IF;
    SELECT d.*,v.estado estado_viaje,v.fecha_inicio::date fecha
        INTO entrega FROM detalle_viaje d JOIN viaje v USING(id_viaje)
        WHERE d.id_detalle_viaje=NEW.id_detalle_viaje FOR UPDATE OF d;
    IF NOT FOUND OR entrega.estado_viaje<>'REGISTRADO' OR entrega.id_gasolinera<>cab.id_gasolinera
        OR entrega.fecha NOT BETWEEN cab.periodo_inicio AND cab.periodo_fin THEN
        RAISE EXCEPTION 'La entrega debe pertenecer a un viaje válido, a la gasolinera y al período de la liquidación'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega';
    END IF;
    IF EXISTS (SELECT 1 FROM detalle_liquidacion d JOIN liquidacion l USING(id_liquidacion)
        WHERE d.id_detalle_viaje=NEW.id_detalle_viaje AND l.estado<>'ANULADA'
        AND d.id_detalle_liquidacion IS DISTINCT FROM NEW.id_detalle_liquidacion) THEN
        RAISE EXCEPTION 'La entrega ya pertenece a una liquidación no anulada'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega_ocupada';
    END IF;
    NEW.galones:=entrega.galones;
    NEW.tarifa_aplicada:=entrega.tarifa_aplicada;
    NEW.valor_transporte:=entrega.valor_transporte;
    RETURN NEW;
END;
$$;

CREATE FUNCTION validar_fecha_viaje() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE vigente tarifa%ROWTYPE;
BEGIN
    FOR vigente IN SELECT t.* FROM tarifa t
        WHERE t.id_tarifa IN (SELECT d.id_tarifa FROM detalle_viaje d WHERE d.id_viaje=NEW.id_viaje)
        ORDER BY t.id_tarifa FOR UPDATE
    LOOP
        IF NEW.fecha_inicio::date < vigente.fecha_inicio OR NEW.fecha_inicio::date > vigente.fecha_fin THEN
            RAISE EXCEPTION 'La tarifa no cubre la fecha del viaje'
                USING ERRCODE = '23514', CONSTRAINT = 'viaje_tarifa_vigente';
        END IF;
    END LOOP;
    RETURN NEW;
END;
$$;

CREATE FUNCTION validar_marca_modelo_referencia() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE ambito_esperado text; marca_actual marca%ROWTYPE; modelo_actual modelo%ROWTYPE; cambio boolean;
BEGIN
 ambito_esperado := CASE TG_TABLE_NAME WHEN 'vehiculo' THEN 'VEHICULO' ELSE 'PRODUCTO' END;
 cambio := TG_OP = 'INSERT';
 IF TG_OP = 'UPDATE' THEN cambio := NEW.id_marca IS DISTINCT FROM OLD.id_marca OR NEW.id_modelo IS DISTINCT FROM OLD.id_modelo; END IF;
 IF NEW.id_marca IS NOT NULL THEN
  SELECT * INTO marca_actual FROM marca WHERE id_marca=NEW.id_marca FOR SHARE;
  IF NOT FOUND OR marca_actual.ambito <> ambito_esperado THEN RAISE EXCEPTION 'La marca no corresponde al tipo de registro' USING ERRCODE='23514',CONSTRAINT='marca_modelo_referencia'; END IF;
  IF cambio AND NOT marca_actual.estado THEN RAISE EXCEPTION 'La marca seleccionada está inactiva' USING ERRCODE='23514',CONSTRAINT='marca_modelo_referencia'; END IF;
 END IF;
 IF NEW.id_modelo IS NOT NULL THEN
  SELECT * INTO modelo_actual FROM modelo WHERE id_modelo=NEW.id_modelo FOR SHARE;
  IF NOT FOUND OR modelo_actual.id_marca IS DISTINCT FROM NEW.id_marca THEN RAISE EXCEPTION 'El modelo no pertenece a la marca seleccionada' USING ERRCODE='23514',CONSTRAINT='marca_modelo_referencia'; END IF;
  IF cambio AND NOT modelo_actual.estado THEN RAISE EXCEPTION 'El modelo seleccionado está inactivo' USING ERRCODE='23514',CONSTRAINT='marca_modelo_referencia'; END IF;
 END IF;
 RETURN NEW;
END; $$;

CREATE FUNCTION validar_movimiento_material() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE material detalle_mantenimiento%ROWTYPE;
BEGIN
    IF NEW.id_detalle_mantenimiento IS NOT NULL THEN
        SELECT * INTO material FROM detalle_mantenimiento
            WHERE id_detalle_mantenimiento = NEW.id_detalle_mantenimiento FOR UPDATE;
        IF FOUND AND (material.origen_producto <> 'INVENTARIO'
            OR material.id_producto IS DISTINCT FROM NEW.id_producto OR material.cantidad <> NEW.cantidad) THEN
            RAISE EXCEPTION 'La salida debe corresponder al producto y cantidad del material de inventario'
                USING ERRCODE = '23514', CONSTRAINT = 'movimiento_material';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION validar_nivel_combustible() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE capacidad numeric; nivel numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 SELECT capacidad_combustible INTO capacidad FROM vehiculo WHERE id_vehiculo=NEW.id_vehiculo;
 IF TG_TABLE_NAME='combustible_control' THEN nivel:=NEW.saldo_inicial;
 ELSE nivel:=NEW.nivel_real; END IF;
 IF capacidad IS NULL OR nivel<0 OR nivel>capacidad THEN
  RAISE EXCEPTION 'El nivel de combustible debe estar entre cero y la capacidad del tanque configurado'
   USING ERRCODE='23514',CONSTRAINT='combustible_nivel_capacidad';
 END IF;
 RETURN NEW;
END; $$;

CREATE FUNCTION validar_pago_forma_historica() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
 IF NEW.forma_pago='NO_DOCUMENTADA' AND NOT EXISTS(SELECT 1 FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor AND historico) THEN
  RAISE EXCEPTION 'La forma no documentada solo se admite en pagos históricos' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION validar_pago_proveedor_historico() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE f factura_proveedor%ROWTYPE; pagado numeric;
BEGIN
 SELECT * INTO f FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor FOR UPDATE;
 IF f.historico AND NEW.estado='REGISTRADO' THEN
  SELECT COALESCE(sum(monto),0) INTO pagado FROM pago_proveedor
   WHERE id_factura_proveedor=f.id_factura_proveedor AND estado='REGISTRADO' AND id_pago_proveedor<>NEW.id_pago_proveedor;
  IF f.estado='ANULADA' OR NEW.fecha_pago<f.fecha_corte OR NEW.monto>f.total-f.importe_pagado_previo-pagado THEN
   RAISE EXCEPTION 'Pago fuera del período o saldo histórico' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION validar_plan_mantenimiento() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE base NUMERIC;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT kilometraje_base INTO base FROM vehiculo WHERE id_vehiculo=NEW.id_vehiculo FOR SHARE;
    IF base IS NOT NULL AND NEW.kilometraje_referencia_inicial>base THEN
        RAISE EXCEPTION 'La referencia del último servicio no puede superar el kilometraje base del vehículo'
            USING ERRCODE='23514', CONSTRAINT='seguimiento_referencia_inicial';
    END IF;
    IF TG_OP='UPDATE' AND (NEW.id_vehiculo<>OLD.id_vehiculo
        OR NEW.kilometraje_referencia_inicial<>OLD.kilometraje_referencia_inicial)
        AND EXISTS(SELECT 1 FROM cumplimiento_plan_mantenimiento
            WHERE id_plan_mantenimiento_vehiculo=OLD.id_plan_mantenimiento_vehiculo) THEN
        RAISE EXCEPTION 'El plan tiene cumplimientos: no se puede cambiar su vehículo ni su referencia inicial'
            USING ERRCODE='23514', CONSTRAINT='seguimiento_plan_historial';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION validar_recorrido_viaje() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE ids INTEGER[]; viaje_id INTEGER; total INTEGER; ultimo INTEGER;
BEGIN
    IF TG_OP = 'INSERT' THEN ids := ARRAY[NEW.id_viaje];
    ELSIF TG_OP = 'DELETE' THEN ids := ARRAY[OLD.id_viaje];
    ELSE ids := ARRAY[OLD.id_viaje, NEW.id_viaje]; END IF;
    FOREACH viaje_id IN ARRAY ids LOOP
        IF NOT EXISTS (SELECT 1 FROM viaje WHERE id_viaje = viaje_id) THEN CONTINUE; END IF;
        SELECT count(*), max(orden) INTO total, ultimo FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) recorrido WHERE id_viaje = viaje_id;
        IF total = 0 OR total <> ultimo OR NOT EXISTS (
            SELECT 1 FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) recorrido WHERE id_viaje = viaje_id AND orden = 1
        ) THEN
            RAISE EXCEPTION 'El recorrido debe contener tramos consecutivos desde 1'
                USING ERRCODE = '23514', CONSTRAINT = 'viaje_recorrido';
        END IF;
        IF EXISTS (
            SELECT 1 FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) a JOIN (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) b
                ON b.id_viaje = a.id_viaje AND b.orden = a.orden + 1
            WHERE a.id_viaje = viaje_id AND (
                a.id_terminal_destino IS DISTINCT FROM b.id_terminal_origen
                OR a.id_gasolinera_destino IS DISTINCT FROM b.id_gasolinera_origen)
        ) THEN
            RAISE EXCEPTION 'Los tramos del viaje no son continuos'
                USING ERRCODE = '23514', CONSTRAINT = 'viaje_recorrido';
        END IF;
        IF EXISTS (
            SELECT 1 FROM detalle_viaje d
            WHERE d.id_viaje = viaje_id AND NOT EXISTS (
                SELECT 1 FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) carga JOIN (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) entrega
                    ON entrega.id_viaje = carga.id_viaje
                WHERE carga.id_viaje = viaje_id AND (
                    (carga.id_terminal_origen = d.id_terminal AND carga.orden <= entrega.orden)
                    OR (carga.id_terminal_destino = d.id_terminal AND carga.orden < entrega.orden))
                    AND entrega.id_gasolinera_destino = d.id_gasolinera
            )
        ) THEN
            RAISE EXCEPTION 'El recorrido debe visitar el terminal antes de la gasolinera de cada entrega'
                USING ERRCODE = '23514', CONSTRAINT = 'viaje_recorrido_entregas';
        END IF;
    END LOOP;
    RETURN NULL;
END;
$$;

CREATE FUNCTION validar_referencia_kilometraje() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='UPDATE' AND (NEW.kilometraje_base IS DISTINCT FROM OLD.kilometraje_base
        OR NEW.fecha_inicio_control_km IS DISTINCT FROM OLD.fecha_inicio_control_km) THEN
        IF EXISTS(SELECT 1 FROM mantenimiento m JOIN cumplimiento_plan_mantenimiento c USING(id_mantenimiento)
            WHERE m.id_vehiculo=OLD.id_vehiculo) THEN
            RAISE EXCEPTION 'El vehículo tiene cumplimientos: no se puede cambiar el origen de su kilometraje'
                USING ERRCODE='23514', CONSTRAINT='seguimiento_base_historial';
        END IF;
        IF EXISTS(SELECT 1 FROM plan_mantenimiento_vehiculo WHERE id_vehiculo=OLD.id_vehiculo
            AND kilometraje_referencia_inicial>NEW.kilometraje_base) THEN
            RAISE EXCEPTION 'El kilometraje base dejaría referencias de planes fuera de su escala'
                USING ERRCODE='23514', CONSTRAINT='seguimiento_referencia_inicial';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION validar_reglas_producto() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE categoria_estado BOOLEAN;
BEGIN
    IF TG_OP = 'INSERT' OR NEW.id_categoria IS DISTINCT FROM OLD.id_categoria THEN
        SELECT estado INTO categoria_estado FROM categoria_producto
            WHERE id_categoria = NEW.id_categoria FOR SHARE;
        IF FOUND AND categoria_estado IS NOT TRUE THEN
            RAISE EXCEPTION 'La categoría seleccionada debe estar activa'
                USING ERRCODE = '23514', CONSTRAINT = 'producto_categoria_activa';
        END IF;
    END IF;

    IF TG_OP = 'UPDATE' AND NEW.unidad_medida IS DISTINCT FROM OLD.unidad_medida THEN
        IF EXISTS (SELECT 1 FROM detalle_factura_proveedor WHERE id_producto = OLD.id_producto)
            OR EXISTS (SELECT 1 FROM movimiento_inventario WHERE id_producto = OLD.id_producto)
            OR EXISTS (SELECT 1 FROM detalle_mantenimiento WHERE id_producto = OLD.id_producto) THEN
            RAISE EXCEPTION 'No se puede cambiar la unidad de un producto con historial'
                USING ERRCODE = '23514', CONSTRAINT = 'producto_unidad_historial';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION validar_tarifas_viaje_final() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE FUNCTION validar_totales_factura_empresa() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE f factura%ROWTYPE; t record; r record;
BEGIN
    SELECT * INTO f FROM factura WHERE id_factura=NEW.id_factura;
    SELECT count(*) cantidad,sum(l.valor_transporte+l.recargo) subtotal,sum(l.retencion) retencion,sum(l.total_liquidacion) neto
    INTO t FROM factura_liquidacion fl JOIN liquidacion l USING(id_liquidacion) WHERE fl.id_factura=f.id_factura;
    IF f.historico THEN
        IF t.cantidad<>0 THEN RAISE EXCEPTION 'Un documento histórico no admite liquidaciones' USING ERRCODE='23514'; END IF;
        RETURN NULL;
    END IF;
    IF f.renglones IS NOT NULL THEN
        SELECT SUM((x->>'importe')::numeric) neto,
            COALESCE(SUM((x->>'importe')::numeric) FILTER (WHERE x->>'id_liquidacion' IS NULL),0) pendiente,
            COUNT(*) FILTER (WHERE x->>'id_liquidacion' IS NOT NULL) vinculadas
        INTO r FROM jsonb_array_elements(f.renglones) x;
        IF r.neto IS DISTINCT FROM f.valor_neto OR r.vinculadas<>t.cantidad
            OR (f.retencion,f.subtotal,f.valor_neto) IS DISTINCT FROM
                (COALESCE(t.retencion,0),COALESCE(t.subtotal,0)+r.pendiente,COALESCE(t.neto,0)+r.pendiente)
            OR EXISTS (
                SELECT 1 FROM jsonb_array_elements(f.renglones) x
                WHERE x->>'id_liquidacion' IS NOT NULL AND NOT EXISTS (
                    SELECT 1 FROM factura_liquidacion fl JOIN liquidacion l USING(id_liquidacion)
                    WHERE fl.id_factura=f.id_factura AND l.id_liquidacion=(x->>'id_liquidacion')::int
                        AND l.total_liquidacion=(x->>'importe')::numeric
                )
            ) THEN
            RAISE EXCEPTION 'Importes inconsistentes con los renglones de la factura'
                USING ERRCODE='23514',CONSTRAINT='factura_cliente_liquidacion';
        END IF;
        RETURN NULL;
    END IF;
    IF t.cantidad=0 OR (f.subtotal,f.retencion,f.valor_neto) IS DISTINCT FROM (t.subtotal,t.retencion,t.neto) THEN
        RAISE EXCEPTION 'Importes inconsistentes con las liquidaciones' USING ERRCODE='23514',CONSTRAINT='factura_cliente_liquidacion';
    END IF;
    RETURN NULL;
END;
$$;

CREATE FUNCTION validar_vigencia_tarifa_viaje() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE vigente tarifa%ROWTYPE;
        fecha_viaje DATE;
BEGIN
    SELECT fecha_inicio::date INTO fecha_viaje FROM viaje WHERE id_viaje=NEW.id_viaje FOR UPDATE;
    SELECT * INTO vigente FROM tarifa WHERE id_tarifa = NEW.id_tarifa FOR UPDATE;
    IF FOUND AND (fecha_viaje::date < vigente.fecha_inicio OR fecha_viaje::date > vigente.fecha_fin) THEN
        RAISE EXCEPTION 'La tarifa no cubre la fecha del viaje'
            USING ERRCODE = '23514', CONSTRAINT = 'viaje_tarifa_vigente';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION versionar_mantenimiento() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.version := OLD.version+1;
    RETURN NEW;
END;
$$;

CREATE FUNCTION vigencia_aplica_viaje(p_desde timestamp without time zone, p_hasta timestamp without time zone, p_fecha date, p_instante timestamp without time zone) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    AS $$
    SELECT CASE WHEN p_instante IS NULL
        THEN tsrange(p_desde,p_hasta,'[)') && tsrange(p_fecha::timestamp,(p_fecha+1)::timestamp,'[)')
        ELSE tsrange(p_desde,p_hasta,'[)') @> p_instante END;
$$;


-- ============================================================
-- 03. Tablas | Catálogos y datos maestros
-- ============================================================

CREATE TABLE provincia (
    id_provincia integer NOT NULL,
    nombre character varying(100) NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    CONSTRAINT provincia_nombre_check CHECK ((btrim((nombre)::text) <> ''::text)),
    CONSTRAINT provincia_pkey PRIMARY KEY (id_provincia)
);

CREATE TABLE ciudad (
    id_ciudad integer NOT NULL,
    id_provincia integer NOT NULL,
    nombre character varying(100) NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    CONSTRAINT ciudad_nombre_check CHECK ((btrim((nombre)::text) <> ''::text)),
    CONSTRAINT ciudad_pkey PRIMARY KEY (id_ciudad)
);

CREATE TABLE empresa (
    id_empresa integer NOT NULL,
    nombre character varying(150) NOT NULL,
    ruc character varying(20),
    representante_legal character varying(150),
    estado boolean DEFAULT true NOT NULL,
    CONSTRAINT empresa_nombre_check CHECK ((btrim((nombre)::text) <> ''::text)),
    CONSTRAINT empresa_pkey PRIMARY KEY (id_empresa),
    CONSTRAINT empresa_ruc_key UNIQUE (ruc)
);

CREATE TABLE terminal (
    id_terminal integer NOT NULL,
    nombre character varying(100) NOT NULL,
    ubicacion character varying(255),
    estado boolean DEFAULT true NOT NULL,
    id_ciudad integer,
    CONSTRAINT terminal_pkey PRIMARY KEY (id_terminal)
);

CREATE TABLE gasolinera (
    id_gasolinera integer NOT NULL,
    nombre character varying(150) NOT NULL,
    ruc character varying(20),
    direccion character varying(255),
    telefono character varying(20),
    correo character varying(150),
    representante_legal character varying(150),
    agente_retencion boolean DEFAULT false NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    id_ciudad integer,
    id_empresa integer,
    CONSTRAINT gasolinera_pkey PRIMARY KEY (id_gasolinera)
);

CREATE TABLE chofer (
    imagen_url character varying(2048),
    id_chofer integer NOT NULL,
    nombre character varying(150) NOT NULL,
    cedula character varying(20),
    telefono character varying(20),
    tipo_remuneracion character varying(50) NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    fecha_inicio_trabajo date,
    fecha_fin_trabajo date,
    CONSTRAINT chk_chofer_tipo_remuneracion CHECK (((tipo_remuneracion)::text = ANY ((ARRAY['DIARIO_FIJO'::character varying, 'DIA_TRABAJADO'::character varying])::text[]))),
    CONSTRAINT remuneracion_periodo_trabajo CHECK (((fecha_fin_trabajo IS NULL) OR ((fecha_inicio_trabajo IS NOT NULL) AND (fecha_fin_trabajo >= fecha_inicio_trabajo)))),
    CONSTRAINT chofer_cedula_key UNIQUE (cedula),
    CONSTRAINT chofer_pkey PRIMARY KEY (id_chofer)
);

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

CREATE TABLE marca (
    id_marca integer NOT NULL,
    ambito character varying(10) NOT NULL,
    nombre character varying(100) NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    CONSTRAINT marca_ambito_check CHECK (((ambito)::text = ANY ((ARRAY['VEHICULO'::character varying, 'PRODUCTO'::character varying])::text[]))),
    CONSTRAINT marca_nombre_check CHECK ((btrim((nombre)::text) <> ''::text)),
    CONSTRAINT marca_pkey PRIMARY KEY (id_marca)
);

CREATE TABLE modelo (
    id_modelo integer NOT NULL,
    id_marca integer NOT NULL,
    nombre character varying(100) NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    CONSTRAINT modelo_nombre_check CHECK ((btrim((nombre)::text) <> ''::text)),
    CONSTRAINT modelo_id_modelo_id_marca_key UNIQUE (id_modelo, id_marca),
    CONSTRAINT modelo_pkey PRIMARY KEY (id_modelo)
);

CREATE TABLE vehiculo (
    imagen_url character varying(2048),
    id_vehiculo integer NOT NULL,
    kilometraje_base numeric(12,2),
    fecha_inicio_control_km timestamp without time zone,
    placa character varying(20) NOT NULL,
    marca_anterior character varying(100),
    modelo_anterior character varying(100),
    anio integer,
    capacidad_transporte numeric(12,2) CONSTRAINT vehiculo_capacidad_galones_not_null NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    id_marca integer,
    id_modelo integer,
    capacidad_combustible numeric(12,4),
    id_chofer_habitual integer,
    CONSTRAINT chk_vehiculo_anio CHECK (((anio IS NULL) OR (anio > 0))),
    CONSTRAINT chk_vehiculo_capacidad CHECK ((capacidad_transporte > (0)::numeric)),
    CONSTRAINT vehiculo_capacidad_combustible_positiva CHECK (((capacidad_combustible > (0)::numeric) AND (capacidad_combustible <> 'NaN'::numeric))),
    CONSTRAINT vehiculo_capacidad_transporte_valida CHECK (((capacidad_transporte > (0)::numeric) AND (capacidad_transporte <> 'NaN'::numeric))),
    CONSTRAINT vehiculo_inicio_control CHECK (((kilometraje_base IS NULL) = (fecha_inicio_control_km IS NULL))),
    CONSTRAINT vehiculo_kilometraje_base_check CHECK ((kilometraje_base >= (0)::numeric)),
    CONSTRAINT vehiculo_modelo_requiere_marca CHECK (((id_modelo IS NULL) OR (id_marca IS NOT NULL))),
    CONSTRAINT vehiculo_pkey PRIMARY KEY (id_vehiculo),
    CONSTRAINT vehiculo_placa_key UNIQUE (placa)
);

CREATE TABLE proveedor (
    id_proveedor integer NOT NULL,
    nombre character varying(150) NOT NULL,
    ruc character varying(20),
    direccion character varying(255),
    telefono character varying(20),
    correo character varying(150),
    estado boolean DEFAULT true NOT NULL,
    CONSTRAINT proveedor_pkey PRIMARY KEY (id_proveedor),
    CONSTRAINT proveedor_ruc_key UNIQUE (ruc)
);

CREATE TABLE producto_transportado (
    id_producto_transportado integer NOT NULL,
    nombre character varying(100) NOT NULL,
    descripcion text,
    unidad_medida character varying(30) DEFAULT 'galón'::character varying NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    CONSTRAINT producto_transportado_unidad_galon CHECK (((unidad_medida)::text = 'galón'::text)),
    CONSTRAINT producto_transportado_nombre_key UNIQUE (nombre),
    CONSTRAINT producto_transportado_pkey PRIMARY KEY (id_producto_transportado)
);

CREATE TABLE banco (
    id_banco integer NOT NULL,
    nombre character varying(100) NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    CONSTRAINT banco_nombre_check CHECK ((btrim((nombre)::text) <> ''::text)),
    CONSTRAINT banco_pkey PRIMARY KEY (id_banco)
);


-- ============================================================
-- 04. Tablas | Configuración y vigencias
-- ============================================================

CREATE TABLE tarifa (
    id_tarifa integer NOT NULL,
    id_gasolinera integer NOT NULL,
    id_terminal integer NOT NULL,
    valor_por_galon numeric(12,4) NOT NULL,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    estado boolean DEFAULT true NOT NULL,
    vigente_desde timestamp without time zone NOT NULL,
    vigente_hasta timestamp without time zone,
    reemplazada_en timestamptz,
    CONSTRAINT chk_tarifa_fechas CHECK (((fecha_fin IS NULL) OR (fecha_fin >= fecha_inicio))),
    CONSTRAINT chk_tarifa_valor CHECK ((valor_por_galon >= (0)::numeric)),
    CONSTRAINT tarifa_fechas_proyectadas CHECK (((fecha_inicio = (vigente_desde)::date) AND (NOT (fecha_fin IS DISTINCT FROM ((vigente_hasta - '00:00:00.000001'::interval))::date)))),
    CONSTRAINT tarifa_intervalo_valido CHECK (((vigente_hasta IS NULL) OR (vigente_hasta > vigente_desde))),
    CONSTRAINT tarifa_pkey PRIMARY KEY (id_tarifa),
    CONSTRAINT tarifa_vigencia_instante EXCLUDE USING gist (id_gasolinera WITH =, id_terminal WITH =, tsrange(vigente_desde, vigente_hasta, '[)'::text) WITH &&) WHERE (estado AND reemplazada_en IS NULL)
);

CREATE TABLE tarifa_capacidad (
    id_tarifa_capacidad integer NOT NULL,
    id_gasolinera integer NOT NULL,
    capacidad_galones integer NOT NULL,
    valor_por_galon numeric(12,4) NOT NULL,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    estado boolean DEFAULT true NOT NULL,
    vigente_desde timestamp without time zone NOT NULL,
    vigente_hasta timestamp without time zone,
    reemplazada_en timestamptz,
    CONSTRAINT tarifa_capacidad_capacidad_galones_check CHECK ((capacidad_galones = ANY (ARRAY[4000, 6000, 8000, 10000]))),
    CONSTRAINT tarifa_capacidad_fechas CHECK (((fecha_fin IS NULL) OR (fecha_fin >= fecha_inicio))),
    CONSTRAINT tarifa_capacidad_fechas_proyectadas CHECK (((fecha_inicio = (vigente_desde)::date) AND (NOT (fecha_fin IS DISTINCT FROM ((vigente_hasta - '00:00:00.000001'::interval))::date)))),
    CONSTRAINT tarifa_capacidad_intervalo_valido CHECK (((vigente_hasta IS NULL) OR (vigente_hasta > vigente_desde))),
    CONSTRAINT tarifa_capacidad_valor_por_galon_check CHECK ((valor_por_galon >= (0)::numeric)),
    CONSTRAINT tarifa_capacidad_pkey PRIMARY KEY (id_tarifa_capacidad),
    CONSTRAINT tarifa_capacidad_vigencia_instante EXCLUDE USING gist (id_gasolinera WITH =, capacidad_galones WITH =, tsrange(vigente_desde, vigente_hasta, '[)'::text) WITH &&) WHERE (estado AND reemplazada_en IS NULL)
);

CREATE TABLE modalidad_tarifa_gasolinera (
    id_modalidad_tarifa integer NOT NULL,
    id_gasolinera integer NOT NULL,
    modalidad character varying(20) NOT NULL,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    fecha_creacion timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    vigente_desde timestamp without time zone NOT NULL,
    vigente_hasta timestamp without time zone,
    reemplazada_en timestamp with time zone,
    CONSTRAINT modalidad_fechas CHECK (((fecha_fin IS NULL) OR (fecha_fin >= fecha_inicio))),
    CONSTRAINT modalidad_tarifa_gasolinera_fechas_proyectadas CHECK (((fecha_inicio = (vigente_desde)::date) AND (NOT (fecha_fin IS DISTINCT FROM ((vigente_hasta - '00:00:00.000001'::interval))::date)))),
    CONSTRAINT modalidad_tarifa_gasolinera_intervalo_valido CHECK (((vigente_hasta IS NULL) OR (vigente_hasta > vigente_desde))),
    CONSTRAINT modalidad_tarifa_gasolinera_modalidad_check CHECK (((modalidad)::text = ANY ((ARRAY['POR_TERMINAL'::character varying, 'POR_CAPACIDAD'::character varying])::text[]))),
    CONSTRAINT modalidad_tarifa_gasolinera_pkey PRIMARY KEY (id_modalidad_tarifa),
    CONSTRAINT modalidad_tarifa_gasolinera_vigencia_instante EXCLUDE USING gist (id_gasolinera WITH =, tsrange(vigente_desde, vigente_hasta, '[)'::text) WITH &&) WHERE (reemplazada_en IS NULL)
);

CREATE TABLE movimiento_financiero_historico (
    id_movimiento_financiero_historico integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fecha date NOT NULL,
    concepto text NOT NULL CHECK (concepto IN ('PRESTAMO', 'ANTICIPO_SUELDO', 'PRESTAMO_RECIBIDO', 'PAGO_SUELDO', 'DESEMBOLSO_PENDIENTE')),
    beneficiario text NOT NULL CHECK (btrim(beneficiario) <> ''),
    monto numeric(14,2) NOT NULL CHECK (monto > 0 AND monto <> 'NaN'),
    numero_cheque text CHECK (btrim(numero_cheque) <> ''),
    observacion text,
    numero_comprobante text,
    CONSTRAINT movimiento_financiero_historico_referencia_check
        CHECK (NULLIF(btrim(numero_cheque), '') IS NOT NULL OR NULLIF(btrim(numero_comprobante), '') IS NOT NULL)
);

CREATE TABLE trayecto (
    id_trayecto integer NOT NULL,
    nombre character varying(303) NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    id_terminal_origen integer,
    id_gasolinera_origen integer,
    id_terminal_destino integer,
    id_gasolinera_destino integer,
    kilometros numeric(10,2) NOT NULL,
    observacion text,
    CONSTRAINT chk_trayecto_destino CHECK ((num_nonnulls(id_terminal_destino, id_gasolinera_destino) = 1)),
    CONSTRAINT chk_trayecto_distinto CHECK (((id_terminal_origen IS DISTINCT FROM id_terminal_destino) OR (id_gasolinera_origen IS DISTINCT FROM id_gasolinera_destino))),
    CONSTRAINT chk_trayecto_origen CHECK ((num_nonnulls(id_terminal_origen, id_gasolinera_origen) = 1)),
    CONSTRAINT trayecto_kilometros_check CHECK ((kilometros > (0)::numeric)),
    CONSTRAINT trayecto_nombre_check CHECK ((btrim((nombre)::text) <> ''::text)),
    CONSTRAINT trayecto_pkey PRIMARY KEY (id_trayecto)
);

CREATE TABLE configuracion_peaje_trayecto (
    id_configuracion_peaje_trayecto integer CONSTRAINT configuracion_peaje_trayect_id_configuracion_peaje_tra_not_null NOT NULL,
    id_trayecto integer NOT NULL,
    importe numeric(12,2) NOT NULL,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    observacion text,
    vigente_desde timestamp without time zone NOT NULL,
    vigente_hasta timestamp without time zone,
    CONSTRAINT configuracion_peaje_trayecto_check CHECK (((fecha_fin IS NULL) OR (fecha_fin >= fecha_inicio))),
    CONSTRAINT configuracion_peaje_trayecto_fechas_proyectadas CHECK (((fecha_inicio = (vigente_desde)::date) AND (NOT (fecha_fin IS DISTINCT FROM ((vigente_hasta - '00:00:00.000001'::interval))::date)))),
    CONSTRAINT configuracion_peaje_trayecto_importe_check CHECK ((importe >= (0)::numeric)),
    CONSTRAINT configuracion_peaje_trayecto_intervalo_valido CHECK (((vigente_hasta IS NULL) OR (vigente_hasta > vigente_desde))),
    CONSTRAINT configuracion_peaje_trayecto_id_configuracion_peaje_trayect_key UNIQUE (id_configuracion_peaje_trayecto, id_trayecto),
    CONSTRAINT configuracion_peaje_trayecto_pkey PRIMARY KEY (id_configuracion_peaje_trayecto),
    CONSTRAINT peaje_vigencia_instante EXCLUDE USING gist (id_trayecto WITH =, tsrange(vigente_desde, vigente_hasta, '[)'::text) WITH &&)
);

CREATE TABLE configuracion_combustible (
    id_configuracion_combustible integer NOT NULL,
    consumo_galones_km numeric(12,6) NOT NULL,
    precio_por_galon numeric(12,4) NOT NULL,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    observacion text,
    vigente_desde timestamp without time zone NOT NULL,
    vigente_hasta timestamp without time zone,
    reemplazada_en timestamptz,
    CONSTRAINT configuracion_combustible_check CHECK (((fecha_fin IS NULL) OR (fecha_fin >= fecha_inicio))),
    CONSTRAINT configuracion_combustible_consumo_galones_km_check CHECK ((consumo_galones_km > (0)::numeric)),
    CONSTRAINT configuracion_combustible_fechas_proyectadas CHECK (((fecha_inicio = (vigente_desde)::date) AND (NOT (fecha_fin IS DISTINCT FROM ((vigente_hasta - '00:00:00.000001'::interval))::date)))),
    CONSTRAINT configuracion_combustible_intervalo_valido CHECK (((vigente_hasta IS NULL) OR (vigente_hasta > vigente_desde))),
    CONSTRAINT configuracion_combustible_precio_por_galon_check CHECK ((precio_por_galon > (0)::numeric)),
    CONSTRAINT configuracion_combustible_pkey PRIMARY KEY (id_configuracion_combustible),
    CONSTRAINT configuracion_combustible_vigencia_instante EXCLUDE USING gist (tsrange(vigente_desde, vigente_hasta, '[)'::text) WITH &&) WHERE (reemplazada_en IS NULL)
);

CREATE TABLE configuracion_remuneracion (
    id_configuracion_remuneracion integer CONSTRAINT configuracion_remuneracion_id_configuracion_remuneraci_not_null NOT NULL,
    importe_diario numeric(12,2) NOT NULL,
    adicional_dia_especial numeric(12,2) NOT NULL,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    observacion text,
    vigente_desde timestamp without time zone NOT NULL,
    vigente_hasta timestamp without time zone,
    reemplazada_en timestamptz,
    CONSTRAINT configuracion_remuneracion_adicional_dia_especial_check CHECK ((adicional_dia_especial >= (0)::numeric)),
    CONSTRAINT configuracion_remuneracion_check CHECK (((fecha_fin IS NULL) OR (fecha_fin >= fecha_inicio))),
    CONSTRAINT configuracion_remuneracion_fechas_proyectadas CHECK (((fecha_inicio = (vigente_desde)::date) AND (NOT (fecha_fin IS DISTINCT FROM ((vigente_hasta - '00:00:00.000001'::interval))::date)))),
    CONSTRAINT configuracion_remuneracion_importe_diario_check CHECK ((importe_diario > (0)::numeric)),
    CONSTRAINT configuracion_remuneracion_intervalo_valido CHECK (((vigente_hasta IS NULL) OR (vigente_hasta > vigente_desde))),
    CONSTRAINT configuracion_remuneracion_pkey PRIMARY KEY (id_configuracion_remuneracion),
    CONSTRAINT configuracion_remuneracion_vigencia_instante EXCLUDE USING gist (tsrange(vigente_desde, vigente_hasta, '[)'::text) WITH &&) WHERE (reemplazada_en IS NULL)
);

CREATE TABLE configuracion_viatico (
    id_configuracion_viatico integer NOT NULL,
    importe_diario numeric(12,2) NOT NULL,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    observacion text,
    vigente_desde timestamp without time zone NOT NULL,
    vigente_hasta timestamp without time zone,
    CONSTRAINT configuracion_viatico_check CHECK (((fecha_fin IS NULL) OR (fecha_fin >= fecha_inicio))),
    CONSTRAINT configuracion_viatico_fechas_proyectadas CHECK (((fecha_inicio = (vigente_desde)::date) AND (NOT (fecha_fin IS DISTINCT FROM ((vigente_hasta - '00:00:00.000001'::interval))::date)))),
    CONSTRAINT configuracion_viatico_importe_diario_check CHECK ((importe_diario > (0)::numeric)),
    CONSTRAINT configuracion_viatico_intervalo_valido CHECK (((vigente_hasta IS NULL) OR (vigente_hasta > vigente_desde))),
    CONSTRAINT configuracion_viatico_pkey PRIMARY KEY (id_configuracion_viatico),
    CONSTRAINT configuracion_viatico_vigencia_instante EXCLUDE USING gist (tsrange(vigente_desde, vigente_hasta, '[)'::text) WITH &&)
);

CREATE TABLE feriado (
    id_feriado integer NOT NULL,
    fecha date NOT NULL,
    descripcion character varying(150) NOT NULL,
    observacion text,
    CONSTRAINT feriado_descripcion_check CHECK ((btrim((descripcion)::text) <> ''::text)),
    CONSTRAINT feriado_fecha_key UNIQUE (fecha),
    CONSTRAINT feriado_pkey PRIMARY KEY (id_feriado)
);


-- ============================================================
-- 05. Tablas | Viajes y costos operativos
-- ============================================================

CREATE TABLE viaje (
    id_viaje integer NOT NULL,
    id_vehiculo integer NOT NULL,
    id_chofer integer NOT NULL,
    fecha_inicio date NOT NULL,
    estado character varying(30) DEFAULT 'REGISTRADO'::character varying NOT NULL,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion character varying(150),
    version integer DEFAULT 1 NOT NULL,
    instante_configuracion timestamp without time zone,
    conservar_costos boolean DEFAULT true NOT NULL,
    kilometraje_efectivo numeric(12,2),
    CONSTRAINT chk_viaje_estado CHECK (((estado)::text = ANY ((ARRAY['REGISTRADO'::character varying, 'ANULADO'::character varying])::text[]))),
    CONSTRAINT viaje_instante_configuracion_fecha CHECK (((instante_configuracion IS NULL) OR ((instante_configuracion)::date = fecha_inicio))),
    CONSTRAINT viaje_kilometraje_efectivo CHECK (((kilometraje_efectivo IS NULL) OR ((kilometraje_efectivo >= (0)::numeric) AND (kilometraje_efectivo <> 'NaN'::numeric) AND conservar_costos))),
    CONSTRAINT viaje_version_check CHECK ((version > 0)),
    CONSTRAINT viaje_pkey PRIMARY KEY (id_viaje)
);

CREATE TABLE tramo_viaje (
    id_tramo_viaje integer NOT NULL,
    id_viaje integer NOT NULL,
    id_trayecto integer NOT NULL,
    id_configuracion_peaje_trayecto integer NOT NULL,
    peaje_aplicado numeric(12,2) NOT NULL,
    orden integer NOT NULL,
    kilometros numeric(10,2) NOT NULL,
    observacion text,
    CONSTRAINT tramo_viaje_kilometros_check CHECK ((kilometros > (0)::numeric)),
    CONSTRAINT tramo_viaje_orden_check CHECK ((orden > 0)),
    CONSTRAINT tramo_viaje_peaje_aplicado_check CHECK ((peaje_aplicado >= (0)::numeric)),
    CONSTRAINT tramo_viaje_pkey PRIMARY KEY (id_tramo_viaje),
    CONSTRAINT uq_tramo_viaje_orden UNIQUE (id_viaje, orden) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE detalle_viaje (
    id_detalle_viaje integer NOT NULL,
    id_viaje integer NOT NULL,
    id_tarifa integer,
    id_producto_transportado integer NOT NULL,
    galones numeric(14,2) NOT NULL,
    tarifa_aplicada numeric(12,4) NOT NULL,
    valor_transporte numeric(14,2) NOT NULL,
    id_tarifa_capacidad integer,
    id_modalidad_tarifa integer NOT NULL,
    id_gasolinera integer NOT NULL,
    id_terminal integer NOT NULL,
    CONSTRAINT chk_detalle_viaje_valores CHECK (((galones > (0)::numeric) AND (tarifa_aplicada >= (0)::numeric) AND (valor_transporte >= (0)::numeric))),
    CONSTRAINT detalle_tarifa_exclusiva CHECK (((id_tarifa IS NULL) <> (id_tarifa_capacidad IS NULL))),
    CONSTRAINT detalle_viaje_pkey PRIMARY KEY (id_detalle_viaje)
);

CREATE TABLE viaje_historial (
    id_historial bigint NOT NULL,
    id_viaje integer NOT NULL,
    id_actor integer NOT NULL,
    motivo character varying(150),
    version_anterior integer NOT NULL,
    version_nueva integer NOT NULL,
    anterior jsonb NOT NULL,
    posterior jsonb NOT NULL,
    fecha timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT viaje_historial_check CHECK ((version_nueva = (version_anterior + 1))),
    CONSTRAINT viaje_historial_motivo_check CHECK ((btrim((motivo)::text) <> ''::text)),
    CONSTRAINT viaje_historial_id_viaje_version_nueva_key UNIQUE (id_viaje, version_nueva),
    CONSTRAINT viaje_historial_pkey PRIMARY KEY (id_historial)
);

CREATE TABLE costo_viaje (
    id_costo integer NOT NULL,
    id_viaje integer NOT NULL,
    id_remuneracion_chofer integer,
    id_viatico_chofer integer,
    id_configuracion_combustible integer,
    kilometros_aplicados numeric(12,2),
    consumo_galones_km_aplicado numeric(12,6),
    precio_por_galon_aplicado numeric(12,4),
    galones_estimados numeric(18,6),
    tipo_costo character varying(100) NOT NULL,
    valor numeric(12,2) NOT NULL,
    descripcion text,
    CONSTRAINT chk_costo_viaje_valor CHECK ((valor >= (0)::numeric)),
    CONSTRAINT costo_viaje_check CHECK ((((tipo_costo)::text = 'VIATICO'::text) = (id_viatico_chofer IS NOT NULL))),
    CONSTRAINT costo_viaje_check1 CHECK (((((tipo_costo)::text = 'COMBUSTIBLE'::text) AND (id_configuracion_combustible IS NOT NULL) AND (kilometros_aplicados IS NOT NULL) AND (kilometros_aplicados > (0)::numeric) AND (consumo_galones_km_aplicado IS NOT NULL) AND (consumo_galones_km_aplicado > (0)::numeric) AND (precio_por_galon_aplicado IS NOT NULL) AND (precio_por_galon_aplicado > (0)::numeric) AND (galones_estimados IS NOT NULL) AND (galones_estimados > (0)::numeric)) OR (((tipo_costo)::text <> 'COMBUSTIBLE'::text) AND (num_nonnulls(id_configuracion_combustible, kilometros_aplicados, consumo_galones_km_aplicado, precio_por_galon_aplicado, galones_estimados) = 0)))),
    CONSTRAINT costo_viaje_tipo_costo_check CHECK (((tipo_costo)::text = ANY ((ARRAY['CHOFER'::character varying, 'VIATICO'::character varying, 'COMBUSTIBLE'::character varying, 'PEAJE'::character varying])::text[]))),
    CONSTRAINT remuneracion_costo_origen CHECK ((((tipo_costo)::text = 'CHOFER'::text) = (id_remuneracion_chofer IS NOT NULL))),
    CONSTRAINT costo_viaje_id_viaje_id_remuneracion_chofer_key UNIQUE (id_viaje, id_remuneracion_chofer),
    CONSTRAINT costo_viaje_id_viaje_tipo_costo_key UNIQUE (id_viaje, tipo_costo),
    CONSTRAINT costo_viaje_pkey PRIMARY KEY (id_costo)
);

CREATE TABLE viatico_chofer (
    id_viatico_chofer integer NOT NULL,
    id_chofer integer NOT NULL,
    id_configuracion_viatico integer NOT NULL,
    fecha date NOT NULL,
    importe_diario_aplicado numeric(12,2) NOT NULL,
    total numeric(12,2) NOT NULL,
    fecha_creacion timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT viatico_chofer_check CHECK (((total = (0)::numeric) OR (total = importe_diario_aplicado))),
    CONSTRAINT viatico_chofer_importe_diario_aplicado_check CHECK ((importe_diario_aplicado > (0)::numeric)),
    CONSTRAINT viatico_chofer_id_chofer_fecha_key UNIQUE (id_chofer, fecha),
    CONSTRAINT viatico_chofer_pkey PRIMARY KEY (id_viatico_chofer)
);

CREATE TABLE remuneracion_chofer (
    id_remuneracion_chofer integer NOT NULL,
    id_chofer integer NOT NULL,
    id_configuracion_remuneracion integer NOT NULL,
    id_feriado integer,
    fecha date NOT NULL,
    tipo_remuneracion_aplicado character varying(20) NOT NULL,
    trabajo_realizado boolean NOT NULL,
    es_domingo boolean NOT NULL,
    importe_base numeric(12,2) NOT NULL,
    importe_adicional numeric(12,2) NOT NULL,
    total numeric(12,2) NOT NULL,
    fecha_creacion timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    observacion text,
    adicional_historico numeric(12,2),
    dentro_periodo_aplicado boolean,
    CONSTRAINT remuneracion_adicional_historico_check CHECK (adicional_historico > 0 AND adicional_historico <> 'NaN'),
    CONSTRAINT remuneracion_chofer_check CHECK ((total = (importe_base + importe_adicional))),
    CONSTRAINT remuneracion_chofer_importe_adicional_check CHECK ((importe_adicional >= (0)::numeric)),
    CONSTRAINT remuneracion_chofer_importe_base_check CHECK ((importe_base >= (0)::numeric)),
    CONSTRAINT remuneracion_chofer_tipo_remuneracion_aplicado_check CHECK (((tipo_remuneracion_aplicado)::text = ANY ((ARRAY['DIARIO_FIJO'::character varying, 'DIA_TRABAJADO'::character varying])::text[]))),
    CONSTRAINT remuneracion_chofer_id_chofer_fecha_key UNIQUE (id_chofer, fecha),
    CONSTRAINT remuneracion_chofer_pkey PRIMARY KEY (id_remuneracion_chofer)
);

CREATE TABLE costo_resolucion (
    id_resolucion integer NOT NULL,
    id_viaje integer,
    id_viatico_chofer integer,
    id_factura_proveedor integer,
    estimado numeric(14,2),
    importe_real numeric(14,2) NOT NULL,
    motivo text,
    estado text DEFAULT 'VIGENTE'::text NOT NULL,
    fecha_creacion timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    id_usuario integer,
    motivo_reapertura text,
    fecha_reapertura timestamp with time zone,
    id_usuario_reapertura integer,
    historico boolean DEFAULT false NOT NULL,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion text,
    CONSTRAINT costo_resolucion_check CHECK ((num_nonnulls(id_viaje, id_viatico_chofer) = 1)),
    CONSTRAINT costo_resolucion_check1 CHECK ((historico OR (estimado IS NOT NULL))),
    CONSTRAINT costo_resolucion_estado_check CHECK ((estado = ANY (ARRAY['VIGENTE'::text, 'ANULADA'::text]))),
    CONSTRAINT costo_resolucion_estimado_check CHECK ((estimado >= (0)::numeric)),
    CONSTRAINT costo_resolucion_importe_real_check CHECK ((importe_real >= (0)::numeric)),
    CONSTRAINT resolucion_importe_documento CHECK ((((importe_real = (0)::numeric) AND (id_factura_proveedor IS NULL) AND (NULLIF(btrim(motivo), ''::text) IS NOT NULL)) OR ((importe_real > (0)::numeric) AND ((id_factura_proveedor IS NOT NULL) OR historico)))),
    CONSTRAINT costo_resolucion_pkey PRIMARY KEY (id_resolucion)
);

CREATE TABLE costo_resolucion_legado (
    id_legado integer NOT NULL,
    id_resolucion integer NOT NULL,
    origen text NOT NULL,
    fecha date NOT NULL,
    monto numeric(14,2) NOT NULL,
    id_vehiculo integer,
    id_proveedor integer,
    numero_comprobante text,
    descripcion text,
    observacion text,
    estado text NOT NULL,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion text,
    CONSTRAINT costo_resolucion_legado_estado_check CHECK ((estado = ANY (ARRAY['REGISTRADO'::text, 'ANULADO'::text]))),
    CONSTRAINT costo_resolucion_legado_monto_check CHECK (((monto > (0)::numeric) AND (monto <> 'NaN'::numeric))),
    CONSTRAINT costo_resolucion_legado_origen_key UNIQUE (origen),
    CONSTRAINT costo_resolucion_legado_pkey PRIMARY KEY (id_legado)
);


-- ============================================================
-- 06. Tablas | Combustible de vehículos
-- ============================================================

CREATE TABLE abastecimiento_combustible (
    id_abastecimiento_combustible integer CONSTRAINT abastecimiento_combustible_id_abastecimiento_combustib_not_null NOT NULL,
    id_vehiculo integer NOT NULL,
    fecha_hora date NOT NULL,
    fecha_hora_exacta timestamp without time zone NOT NULL,
    kilometraje_odometro numeric(12,2),
    galones numeric(12,4) NOT NULL,
    tanque_lleno boolean NOT NULL,
    observacion text,
    monto numeric(14,2) NOT NULL,
    id_proveedor integer,
    numero_comprobante character varying(100),
    estado text DEFAULT 'REGISTRADO'::text NOT NULL,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion text,
    descripcion text,
    observacion_economica text,
    pago_directo_historico boolean DEFAULT false NOT NULL,
    CONSTRAINT abastecimiento_combustible_check CHECK ((((estado = 'REGISTRADO'::text) AND (fecha_anulacion IS NULL) AND (motivo_anulacion IS NULL)) OR ((estado = 'ANULADO'::text) AND (fecha_anulacion IS NOT NULL) AND (NULLIF(btrim(motivo_anulacion), ''::text) IS NOT NULL)))),
    CONSTRAINT abastecimiento_combustible_estado_check CHECK ((estado = ANY (ARRAY['REGISTRADO'::text, 'ANULADO'::text]))),
    CONSTRAINT abastecimiento_combustible_galones_check CHECK ((galones > (0)::numeric)),
    CONSTRAINT abastecimiento_combustible_kilometraje_odometro_check CHECK ((kilometraje_odometro >= (0)::numeric)),
    CONSTRAINT abastecimiento_combustible_monto_check CHECK (((monto > (0)::numeric) AND (monto <> 'NaN'::numeric))),
    CONSTRAINT abastecimiento_fecha_hora_coherente CHECK (((fecha_hora_exacta)::date = fecha_hora)),
    CONSTRAINT abastecimiento_combustible_pkey PRIMARY KEY (id_abastecimiento_combustible)
);

CREATE INDEX abastecimiento_combustible_instante
    ON abastecimiento_combustible USING btree (id_vehiculo, fecha_hora_exacta)
    WHERE (estado = 'REGISTRADO'::text);

CREATE TABLE abastecimiento_factura (
    id_abastecimiento_combustible integer NOT NULL,
    id_factura_proveedor integer NOT NULL,
    CONSTRAINT abastecimiento_factura_id_factura_proveedor_key UNIQUE (id_factura_proveedor),
    CONSTRAINT abastecimiento_factura_pkey PRIMARY KEY (id_abastecimiento_combustible)
);

CREATE TABLE combustible_control (
    id_vehiculo integer NOT NULL,
    fecha_inicio date NOT NULL,
    saldo_inicial numeric(12,4) NOT NULL,
    CONSTRAINT combustible_saldo_inicial_no_negativo CHECK ((saldo_inicial >= (0)::numeric)),
    CONSTRAINT combustible_control_pkey PRIMARY KEY (id_vehiculo)
);

CREATE TABLE combustible_ajuste (
    id_ajuste integer NOT NULL,
    id_vehiculo integer NOT NULL,
    fecha date DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil'::text))::date NOT NULL,
    fecha_hora_exacta timestamp without time zone NOT NULL,
    registrado_en timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    modificado_en timestamptz,
    modificado_por integer,
    anulado_en timestamptz,
    anulado_por integer,
    saldo_anterior numeric(18,6) NOT NULL,
    nivel_real numeric(12,4) NOT NULL,
    diferencia numeric(18,6) GENERATED ALWAYS AS ((nivel_real - saldo_anterior)) STORED,
    motivo text NOT NULL,
    id_usuario integer,
    CONSTRAINT combustible_ajuste_motivo_check CHECK ((length(TRIM(BOTH FROM motivo)) > 0)),
    CONSTRAINT combustible_ajuste_nivel_real_check CHECK ((nivel_real >= (0)::numeric)),
    CONSTRAINT combustible_ajuste_fecha_hora_coherente CHECK (((fecha_hora_exacta)::date = fecha)),
    CONSTRAINT combustible_ajuste_pkey PRIMARY KEY (id_ajuste)
);


CREATE TABLE combustible_desembolso_historico (
    id_combustible_historico integer CONSTRAINT combustible_desembolso_histor_id_combustible_historico_not_null NOT NULL,
    origen text NOT NULL,
    fecha date NOT NULL,
    monto numeric(14,2) NOT NULL,
    id_vehiculo integer,
    id_proveedor integer,
    numero_comprobante text,
    descripcion text,
    observacion text,
    estado text DEFAULT 'REGISTRADO'::text NOT NULL,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion text,
    CONSTRAINT combustible_desembolso_historico_check CHECK ((((estado = 'REGISTRADO'::text) AND (fecha_anulacion IS NULL) AND (motivo_anulacion IS NULL)) OR ((estado = 'ANULADO'::text) AND (fecha_anulacion IS NOT NULL) AND (NULLIF(btrim(motivo_anulacion), ''::text) IS NOT NULL)))),
    CONSTRAINT combustible_desembolso_historico_estado_check CHECK ((estado = ANY (ARRAY['REGISTRADO'::text, 'ANULADO'::text]))),
    CONSTRAINT combustible_desembolso_historico_monto_check CHECK (((monto > (0)::numeric) AND (monto <> 'NaN'::numeric))),
    CONSTRAINT combustible_desembolso_historico_origen_check CHECK ((btrim(origen) <> ''::text)),
    CONSTRAINT combustible_desembolso_historico_origen_key UNIQUE (origen),
    CONSTRAINT combustible_desembolso_historico_pkey PRIMARY KEY (id_combustible_historico)
);


-- ============================================================
-- 07. Tablas | Finanzas y facturación
-- ============================================================

CREATE TABLE liquidacion (
    id_liquidacion integer NOT NULL,
    id_gasolinera integer NOT NULL,
    fecha_generacion timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    fecha_limite_confirmacion date,
    fecha_confirmacion timestamp without time zone,
    fecha_envio timestamp without time zone,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion character varying(150),
    periodo_inicio date NOT NULL,
    periodo_fin date NOT NULL,
    total_galones numeric(14,2) DEFAULT 0 NOT NULL,
    valor_transporte numeric(14,2) DEFAULT 0 NOT NULL,
    retencion numeric(14,2) DEFAULT 0 NOT NULL,
    recargo numeric(14,2) DEFAULT 0 NOT NULL,
    total_liquidacion numeric(14,2) DEFAULT 0 NOT NULL,
    estado character varying(30) DEFAULT 'BORRADOR'::character varying NOT NULL,
    observacion text,
    version integer DEFAULT 1 NOT NULL,
    recargos jsonb DEFAULT '[]'::jsonb NOT NULL,
    tasa_retencion numeric(4,2) DEFAULT 0 NOT NULL,
    CONSTRAINT chk_liquidacion_periodo CHECK ((periodo_fin >= periodo_inicio)),
    CONSTRAINT chk_liquidacion_valores CHECK (((total_galones >= (0)::numeric) AND (valor_transporte >= (0)::numeric) AND (retencion >= (0)::numeric) AND (recargo >= (0)::numeric) AND (total_liquidacion >= (0)::numeric))),
    CONSTRAINT liquidacion_estado CHECK (((estado)::text = ANY ((ARRAY['BORRADOR'::character varying, 'PREPARADA'::character varying, 'CONFIRMADA'::character varying, 'ANULADA'::character varying])::text[]))),
    CONSTRAINT liquidacion_fechas CHECK (((((estado)::text = 'BORRADOR'::text) AND (fecha_envio IS NULL) AND (fecha_confirmacion IS NULL) AND (fecha_anulacion IS NULL) AND (motivo_anulacion IS NULL)) OR (((estado)::text = 'PREPARADA'::text) AND (fecha_envio IS NOT NULL) AND (fecha_confirmacion IS NULL) AND (fecha_anulacion IS NULL) AND (motivo_anulacion IS NULL)) OR (((estado)::text = 'CONFIRMADA'::text) AND (fecha_envio IS NOT NULL) AND (fecha_confirmacion IS NOT NULL) AND (fecha_anulacion IS NULL) AND (motivo_anulacion IS NULL)) OR (((estado)::text = 'ANULADA'::text) AND (fecha_anulacion IS NOT NULL) AND (motivo_anulacion IS NOT NULL) AND (btrim((motivo_anulacion)::text) <> ''::text)))),
    CONSTRAINT liquidacion_orden_fechas CHECK ((((fecha_confirmacion IS NULL) OR ((fecha_envio IS NOT NULL) AND (fecha_confirmacion >= fecha_envio))) AND ((fecha_anulacion IS NULL) OR (fecha_anulacion >= COALESCE(fecha_confirmacion, fecha_envio, fecha_generacion))))),
    CONSTRAINT liquidacion_recargos_lista CHECK ((jsonb_typeof(recargos) = 'array'::text)),
    CONSTRAINT liquidacion_tasa_retencion CHECK ((tasa_retencion = ANY (ARRAY[(0)::numeric, 0.01]))),
    CONSTRAINT liquidacion_version_check CHECK ((version > 0)),
    CONSTRAINT liquidacion_pkey PRIMARY KEY (id_liquidacion)
);

CREATE TABLE detalle_liquidacion (
    id_detalle_liquidacion integer NOT NULL,
    id_liquidacion integer NOT NULL,
    id_detalle_viaje integer NOT NULL,
    galones numeric(14,2) NOT NULL,
    tarifa_aplicada numeric(12,4) NOT NULL,
    valor_transporte numeric(14,2) NOT NULL,
    CONSTRAINT detalle_liquidacion_galones_check CHECK ((galones > (0)::numeric)),
    CONSTRAINT detalle_liquidacion_tarifa_aplicada_check CHECK ((tarifa_aplicada >= (0)::numeric)),
    CONSTRAINT detalle_liquidacion_valor_transporte_check CHECK ((valor_transporte >= (0)::numeric)),
    CONSTRAINT detalle_liquidacion_entrega_unica UNIQUE (id_liquidacion, id_detalle_viaje),
    CONSTRAINT detalle_liquidacion_pkey PRIMARY KEY (id_detalle_liquidacion)
);

CREATE TABLE liquidacion_estado_historial (
    id_historial bigint NOT NULL,
    id_liquidacion integer NOT NULL,
    estado_anterior character varying(20) NOT NULL,
    estado_nuevo character varying(20) NOT NULL,
    fecha timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    id_usuario integer,
    version integer NOT NULL,
    CONSTRAINT liquidacion_estado_historial_id_liquidacion_version_key UNIQUE (id_liquidacion, version),
    CONSTRAINT liquidacion_estado_historial_pkey PRIMARY KEY (id_historial)
);

CREATE TABLE factura (
    renglones jsonb CHECK (renglones IS NULL OR (jsonb_typeof(renglones)='array' AND jsonb_array_length(renglones)>0)),
    id_factura integer NOT NULL,
    numero_factura character varying(50) NOT NULL,
    fecha_emision date DEFAULT CURRENT_DATE NOT NULL,
    fecha_vencimiento date,
    subtotal numeric(14,2) NOT NULL,
    retencion numeric(14,2) DEFAULT 0 NOT NULL,
    valor_neto numeric(14,2) NOT NULL,
    estado character varying(30) DEFAULT 'REGISTRADA'::character varying NOT NULL,
    observacion text,
    fecha_creacion timestamp without time zone DEFAULT clock_timestamp() NOT NULL,
    id_usuario_creacion integer,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion character varying(150),
    id_usuario_anulacion integer,
    id_empresa integer NOT NULL,
    historico boolean DEFAULT false NOT NULL,
    importe_pagado_previo numeric(14,2) DEFAULT 0 NOT NULL,
    fecha_corte date,
    archivo_origen text,
    hoja_origen text,
    fila_origen integer,
    huella_origen character varying(64),
    importe_ajuste_cierre numeric(14,2) NOT NULL DEFAULT 0,
    fecha_ajuste_cierre timestamptz,
    motivo_ajuste_cierre varchar(150),
    usuario_ajuste_cierre integer,
    CONSTRAINT factura_ajuste_cierre_check CHECK (
        (importe_ajuste_cierre = 0 AND fecha_ajuste_cierre IS NULL
            AND motivo_ajuste_cierre IS NULL AND usuario_ajuste_cierre IS NULL)
        OR (importe_ajuste_cierre > 0 AND importe_ajuste_cierre * 20 < valor_neto
            AND fecha_ajuste_cierre IS NOT NULL AND NULLIF(btrim(motivo_ajuste_cierre), '') IS NOT NULL
            AND usuario_ajuste_cierre IS NOT NULL)
    ),
    CONSTRAINT chk_factura_valores CHECK (((subtotal >= (0)::numeric) AND (retencion >= (0)::numeric) AND (valor_neto >= (0)::numeric))),
    CONSTRAINT factura_estado_cliente CHECK (((estado)::text = ANY ((ARRAY['REGISTRADA'::character varying, 'ANULADA'::character varying])::text[]))),
    CONSTRAINT factura_neto CHECK ((valor_neto = (subtotal - retencion))),
    CONSTRAINT factura_origen_historico CHECK ((((NOT historico) AND (importe_pagado_previo = (0)::numeric) AND (fecha_corte IS NULL) AND (archivo_origen IS NULL) AND (hoja_origen IS NULL) AND (fila_origen IS NULL) AND (huella_origen IS NULL)) OR (historico AND (fecha_corte IS NOT NULL) AND ((importe_pagado_previo = (0)::numeric) OR (fecha_emision < fecha_corte)) AND (NULLIF(btrim(archivo_origen), ''::text) IS NOT NULL) AND (NULLIF(btrim(hoja_origen), ''::text) IS NOT NULL) AND (fila_origen > 0) AND (fila_origen IS NOT NULL) AND ((huella_origen)::text ~ '^[a-f0-9]{64}$'::text) AND (huella_origen IS NOT NULL)))),
    CONSTRAINT factura_saldo_previo CHECK (((importe_pagado_previo >= (0)::numeric) AND (importe_pagado_previo <= valor_neto))),
    CONSTRAINT factura_vencimiento CHECK (((fecha_vencimiento IS NULL) OR (fecha_vencimiento >= fecha_emision))),
    CONSTRAINT factura_numero_factura_key UNIQUE (numero_factura),
    CONSTRAINT factura_pkey PRIMARY KEY (id_factura)
);

CREATE TABLE factura_liquidacion (
    id_factura integer NOT NULL,
    id_liquidacion integer NOT NULL,
    vigente boolean DEFAULT true NOT NULL,
    CONSTRAINT factura_liquidacion_pkey PRIMARY KEY (id_factura, id_liquidacion)
);

CREATE TABLE pago (
    id_pago integer NOT NULL,
    id_factura integer NOT NULL,
    fecha_pago date DEFAULT CURRENT_DATE NOT NULL,
    monto numeric(14,2) NOT NULL,
    forma_pago character varying(50),
    banco character varying(100),
    numero_comprobante character varying(100),
    observacion text,
    estado character varying(20) DEFAULT 'REGISTRADO'::character varying NOT NULL,
    fecha_creacion timestamp without time zone DEFAULT clock_timestamp() NOT NULL,
    id_usuario_creacion integer,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion character varying(150),
    id_usuario_anulacion integer,
    id_banco integer,
    CONSTRAINT chk_pago_monto CHECK ((monto > (0)::numeric)),
    CONSTRAINT pago_estado_cliente CHECK (((estado)::text = ANY ((ARRAY['REGISTRADO'::character varying, 'ANULADO'::character varying])::text[]))),
    CONSTRAINT pago_pkey PRIMARY KEY (id_pago)
);

CREATE TABLE factura_proveedor (
    id_factura_proveedor integer NOT NULL,
    id_proveedor integer NOT NULL,
    numero_factura character varying(50) NOT NULL,
    fecha_emision date NOT NULL,
    fecha_vencimiento date,
    subtotal numeric(14,2),
    descuento_total numeric(14,2) DEFAULT 0,
    impuestos numeric(14,2) DEFAULT 0,
    total numeric(14,2) NOT NULL,
    estado character varying(30) DEFAULT 'REGISTRADA'::character varying NOT NULL,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion character varying(150),
    historico boolean DEFAULT false NOT NULL,
    importe_pagado_previo numeric(14,2) DEFAULT 0 NOT NULL,
    fecha_corte date,
    archivo_origen text,
    hoja_origen text,
    fila_origen integer,
    huella_origen character varying(64),
    importe_final_sin_desglose boolean DEFAULT false NOT NULL,
    importe_ajuste_cierre numeric(14,2) NOT NULL DEFAULT 0,
    fecha_ajuste_cierre timestamptz,
    motivo_ajuste_cierre varchar(150),
    usuario_ajuste_cierre integer,
    CONSTRAINT factura_proveedor_ajuste_cierre_check CHECK (
        (importe_ajuste_cierre = 0 AND fecha_ajuste_cierre IS NULL
            AND motivo_ajuste_cierre IS NULL AND usuario_ajuste_cierre IS NULL)
        OR (importe_ajuste_cierre > 0 AND importe_ajuste_cierre * 20 < total
            AND fecha_ajuste_cierre IS NOT NULL AND motivo_ajuste_cierre IS NOT NULL
            AND btrim(motivo_ajuste_cierre) <> '' AND usuario_ajuste_cierre IS NOT NULL)
    ),
    CONSTRAINT chk_factura_proveedor_estado CHECK (((estado)::text = ANY ((ARRAY['REGISTRADA'::character varying, 'ANULADA'::character varying])::text[]))),
    CONSTRAINT chk_factura_proveedor_monto CHECK (((subtotal >= (0)::numeric) AND (descuento_total >= (0)::numeric) AND (impuestos >= (0)::numeric) AND (total = (subtotal + impuestos)))),
    CONSTRAINT factura_proveedor_desglose CHECK (((historico AND (subtotal IS NULL) AND (descuento_total IS NULL) AND (impuestos IS NULL) AND (total >= (0)::numeric)) OR ((subtotal IS NOT NULL) AND (descuento_total IS NOT NULL) AND (impuestos IS NOT NULL)))),
    CONSTRAINT factura_proveedor_origen_historico CHECK ((((NOT historico) AND (importe_pagado_previo = (0)::numeric) AND (fecha_corte IS NULL) AND (archivo_origen IS NULL) AND (hoja_origen IS NULL) AND (fila_origen IS NULL) AND (huella_origen IS NULL)) OR (historico AND (fecha_corte IS NOT NULL) AND ((importe_pagado_previo = (0)::numeric) OR (fecha_emision < fecha_corte)) AND (NULLIF(btrim(archivo_origen), ''::text) IS NOT NULL) AND (NULLIF(btrim(hoja_origen), ''::text) IS NOT NULL) AND (fila_origen > 0) AND (fila_origen IS NOT NULL) AND ((huella_origen)::text ~ '^[a-f0-9]{64}$'::text) AND (huella_origen IS NOT NULL)))),
    CONSTRAINT factura_proveedor_saldo_previo CHECK (((importe_pagado_previo >= (0)::numeric) AND (importe_pagado_previo <= total))),
    CONSTRAINT factura_proveedor_pkey PRIMARY KEY (id_factura_proveedor),
    CONSTRAINT uq_factura_proveedor_numero UNIQUE (id_proveedor, numero_factura)
);

CREATE TABLE prestamo_mechita (
    id_factura_proveedor integer PRIMARY KEY REFERENCES factura_proveedor(id_factura_proveedor),
    tipo_prestamo_mechita text NOT NULL,
    mes_sueldos date,
    respaldo_prestamo text NOT NULL CHECK (btrim(respaldo_prestamo) <> ''),
    CHECK (
        (tipo_prestamo_mechita = 'SUELDOS' AND mes_sueldos IS NOT NULL AND EXTRACT(DAY FROM mes_sueldos) = 1)
        OR (tipo_prestamo_mechita = 'OTROS' AND mes_sueldos IS NULL)
    )
);

CREATE TABLE detalle_factura_proveedor (
    id_detalle_factura_proveedor integer NOT NULL,
    id_factura_proveedor integer NOT NULL,
    id_producto integer,
    tipo_concepto character varying(20) NOT NULL,
    descripcion text NOT NULL,
    cantidad numeric(12,2) NOT NULL,
    precio_unitario numeric(12,2) NOT NULL,
    descuento numeric(14,2) DEFAULT 0 NOT NULL,
    subtotal numeric(14,2) NOT NULL,
    porcentaje_impuesto numeric(7,4) NOT NULL,
    impuesto numeric(14,2) NOT NULL,
    total_linea numeric(14,2) NOT NULL,
    CONSTRAINT chk_detalle_factura_concepto CHECK (((((tipo_concepto)::text = 'PRODUCTO'::text) AND (id_producto IS NOT NULL)) OR (((tipo_concepto)::text = 'SERVICIO'::text) AND (id_producto IS NULL)))),
    CONSTRAINT chk_detalle_factura_descripcion CHECK ((btrim(descripcion) <> ''::text)),
    CONSTRAINT chk_detalle_factura_proveedor_valores CHECK (((cantidad > (0)::numeric) AND (precio_unitario >= (0)::numeric) AND (descuento >= (0)::numeric) AND (descuento <= round((cantidad * precio_unitario), 2)) AND (subtotal = (round((cantidad * precio_unitario), 2) - descuento)) AND ((porcentaje_impuesto >= (0)::numeric) AND (porcentaje_impuesto <= (100)::numeric)) AND (impuesto = round(((subtotal * porcentaje_impuesto) / (100)::numeric), 2)) AND (total_linea = (subtotal + impuesto)))),
    CONSTRAINT detalle_factura_proveedor_pkey PRIMARY KEY (id_detalle_factura_proveedor)
);

CREATE TABLE pago_proveedor (
    id_pago_proveedor integer NOT NULL,
    id_factura_proveedor integer NOT NULL,
    estado character varying(20) DEFAULT 'REGISTRADO'::character varying NOT NULL,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion character varying(150),
    fecha_pago date DEFAULT CURRENT_DATE NOT NULL,
    monto numeric(14,2) NOT NULL,
    forma_pago character varying(50),
    numero_cheque character varying(100),
    numero_comprobante character varying(100),
    observacion text,
    CONSTRAINT chk_pago_proveedor_anulacion CHECK (((((estado)::text = 'REGISTRADO'::text) AND (fecha_anulacion IS NULL) AND (motivo_anulacion IS NULL)) OR (((estado)::text = 'ANULADO'::text) AND (fecha_anulacion IS NOT NULL) AND (motivo_anulacion IS NOT NULL) AND (btrim((motivo_anulacion)::text) <> ''::text)))),
    CONSTRAINT chk_pago_proveedor_estado CHECK (((estado)::text = ANY ((ARRAY['REGISTRADO'::character varying, 'ANULADO'::character varying])::text[]))),
    CONSTRAINT chk_pago_proveedor_monto CHECK ((monto > (0)::numeric)),
    CONSTRAINT pago_proveedor_pkey PRIMARY KEY (id_pago_proveedor)
);

CREATE TABLE categoria_gasto (
    id_categoria_gasto integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre varchar(100) NOT NULL CHECK (btrim(nombre) <> ''),
    estado boolean NOT NULL DEFAULT true
);

CREATE UNIQUE INDEX uq_categoria_gasto_nombre
    ON categoria_gasto (lower(regexp_replace(btrim(nombre), '\s+', ' ', 'g')));

INSERT INTO categoria_gasto(nombre) VALUES ('Pagos'), ('Compras');

CREATE TABLE gasto (
    id_gasto integer NOT NULL,
    id_categoria_gasto integer REFERENCES categoria_gasto(id_categoria_gasto),
    id_vehiculo integer,
    id_proveedor integer,
    estado character varying(20) DEFAULT 'REGISTRADO'::character varying NOT NULL,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion character varying(150),
    fecha date DEFAULT CURRENT_DATE NOT NULL,
    monto numeric(14,2) NOT NULL,
    descripcion text,
    numero_comprobante character varying(100),
    observacion text,
    CONSTRAINT chk_gasto_monto CHECK ((monto >= (0)::numeric)),
    CONSTRAINT gasto_check CHECK (((((estado)::text = 'REGISTRADO'::text) AND (fecha_anulacion IS NULL) AND (motivo_anulacion IS NULL)) OR (((estado)::text = 'ANULADO'::text) AND (fecha_anulacion IS NOT NULL) AND (motivo_anulacion IS NOT NULL) AND (btrim((motivo_anulacion)::text) <> ''::text)))),
    CONSTRAINT gasto_estado_check CHECK (((estado)::text = ANY ((ARRAY['REGISTRADO'::character varying, 'ANULADO'::character varying])::text[]))),
    CONSTRAINT gasto_pkey PRIMARY KEY (id_gasto)
);


-- ============================================================
-- 08. Tablas | Mantenimiento e inventario
-- ============================================================

CREATE TABLE mantenimiento (
    id_mantenimiento integer NOT NULL,
    estado character varying(20) DEFAULT 'REGISTRADO'::character varying NOT NULL,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion character varying(150),
    id_vehiculo integer NOT NULL,
    id_proveedor integer,
    fecha_inicio date NOT NULL,
    tipo character varying(100) NOT NULL,
    monto numeric(14,2) NOT NULL,
    descripcion text,
    observacion text,
    clase character varying(20),
    id_factura_proveedor integer,
    version integer DEFAULT 1 NOT NULL,
    pago_directo_automatico boolean DEFAULT false NOT NULL,
    CONSTRAINT chk_mantenimiento_monto CHECK ((monto >= (0)::numeric)),
    CONSTRAINT mantenimiento_clase_check CHECK (((clase)::text = ANY ((ARRAY['PREVENTIVO'::character varying, 'CORRECTIVO'::character varying])::text[]))),
    CONSTRAINT mantenimiento_estado_check CHECK (((estado)::text = ANY ((ARRAY['REGISTRADO'::character varying, 'ANULADO'::character varying])::text[]))),
    CONSTRAINT mantenimiento_version_check CHECK ((version > 0)),
    CONSTRAINT mantenimiento_id_factura_proveedor_key UNIQUE (id_factura_proveedor),
    CONSTRAINT mantenimiento_pkey PRIMARY KEY (id_mantenimiento)
);

CREATE TABLE mantenimiento_historial (
    id_historial bigint NOT NULL,
    id_mantenimiento integer NOT NULL,
    id_actor integer NOT NULL,
    fecha timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    version_anterior integer NOT NULL,
    version_nueva integer NOT NULL,
    anterior jsonb NOT NULL,
    posterior jsonb NOT NULL,
    CONSTRAINT mantenimiento_historial_id_mantenimiento_version_nueva_key UNIQUE (id_mantenimiento, version_nueva),
    CONSTRAINT mantenimiento_historial_pkey PRIMARY KEY (id_historial)
);

CREATE TABLE plan_mantenimiento_vehiculo (
    id_plan_mantenimiento_vehiculo integer CONSTRAINT plan_mantenimiento_vehiculo_id_plan_mantenimiento_vehi_not_null NOT NULL,
    id_vehiculo integer NOT NULL,
    nombre character varying(150) NOT NULL,
    intervalo_km numeric(12,2) NOT NULL,
    kilometraje_referencia_inicial numeric(12,2) CONSTRAINT plan_mantenimiento_vehiculo_kilometraje_referencia_ini_not_null NOT NULL,
    anticipacion_aviso_km numeric(12,2) DEFAULT 0 NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    observacion text,
    CONSTRAINT plan_mantenimiento_vehiculo_anticipacion_aviso_km_check CHECK ((anticipacion_aviso_km >= (0)::numeric)),
    CONSTRAINT plan_mantenimiento_vehiculo_intervalo_km_check CHECK ((intervalo_km > (0)::numeric)),
    CONSTRAINT plan_mantenimiento_vehiculo_kilometraje_referencia_inicia_check CHECK ((kilometraje_referencia_inicial >= (0)::numeric)),
    CONSTRAINT plan_mantenimiento_vehiculo_nombre_check CHECK ((btrim((nombre)::text) <> ''::text)),
    CONSTRAINT plan_mantenimiento_vehiculo_pkey PRIMARY KEY (id_plan_mantenimiento_vehiculo)
);

CREATE TABLE cumplimiento_plan_mantenimiento (
    id_cumplimiento_plan_mantenimiento integer CONSTRAINT cumplimiento_plan_mantenimi_id_cumplimiento_plan_mante_not_null NOT NULL,
    id_mantenimiento integer NOT NULL,
    id_plan_mantenimiento_vehiculo integer CONSTRAINT cumplimiento_plan_mantenimi_id_plan_mantenimiento_vehi_not_null NOT NULL,
    kilometraje_aplicado numeric(12,2) NOT NULL,
    CONSTRAINT cumplimiento_plan_mantenimiento_kilometraje_aplicado_check CHECK ((kilometraje_aplicado >= (0)::numeric)),
    CONSTRAINT cumplimiento_plan_mantenimien_id_mantenimiento_id_plan_mant_key UNIQUE (id_mantenimiento, id_plan_mantenimiento_vehiculo),
    CONSTRAINT cumplimiento_plan_mantenimiento_pkey PRIMARY KEY (id_cumplimiento_plan_mantenimiento)
);

CREATE TABLE detalle_mantenimiento (
    id_detalle_mantenimiento integer NOT NULL,
    id_mantenimiento integer NOT NULL,
    id_producto integer,
    origen_producto character varying(20) DEFAULT 'INVENTARIO'::character varying NOT NULL,
    descripcion_producto character varying(200),
    cantidad numeric(12,2) NOT NULL,
    observacion text,
    vigente boolean DEFAULT true NOT NULL,
    CONSTRAINT chk_detalle_mantenimiento_cantidad CHECK ((cantidad > (0)::numeric)),
    CONSTRAINT chk_detalle_mantenimiento_origen CHECK (((((origen_producto)::text = 'INVENTARIO'::text) AND (id_producto IS NOT NULL)) OR (((origen_producto)::text = 'EXTERNO'::text) AND (id_producto IS NULL) AND (descripcion_producto IS NOT NULL) AND (btrim((descripcion_producto)::text) <> ''::text)))),
    CONSTRAINT detalle_mantenimiento_pkey PRIMARY KEY (id_detalle_mantenimiento)
);

CREATE TABLE pago_mantenimiento_directo (
    id_pago_mantenimiento integer NOT NULL,
    id_mantenimiento integer NOT NULL,
    fecha date NOT NULL,
    monto numeric(14,2) NOT NULL,
    numero_comprobante character varying(100),
    descripcion text,
    observacion text,
    estado text DEFAULT 'REGISTRADO'::text NOT NULL,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion text,
    CONSTRAINT pago_mantenimiento_directo_check CHECK ((((estado = 'REGISTRADO'::text) AND (fecha_anulacion IS NULL) AND (motivo_anulacion IS NULL)) OR ((estado = 'ANULADO'::text) AND (fecha_anulacion IS NOT NULL) AND (NULLIF(btrim(motivo_anulacion), ''::text) IS NOT NULL)))),
    CONSTRAINT pago_mantenimiento_directo_estado_check CHECK ((estado = ANY (ARRAY['REGISTRADO'::text, 'ANULADO'::text]))),
    CONSTRAINT pago_mantenimiento_directo_monto_check CHECK (((monto > (0)::numeric) AND (monto <> 'NaN'::numeric))),
    CONSTRAINT pago_mantenimiento_directo_pkey PRIMARY KEY (id_pago_mantenimiento)
);

CREATE TABLE categoria_producto (
    es_llanta boolean DEFAULT false NOT NULL,
    id_categoria integer NOT NULL,
    nombre character varying(100) NOT NULL,
    descripcion text,
    estado boolean DEFAULT true NOT NULL,
    CONSTRAINT categoria_producto_nombre_key UNIQUE (nombre),
    CONSTRAINT categoria_producto_pkey PRIMARY KEY (id_categoria)
);

CREATE TABLE producto (
    condicion_llanta character varying(20),
    imagen_url character varying(2048),
    id_producto integer NOT NULL,
    id_categoria integer NOT NULL,
    nombre character varying(150) NOT NULL,
    medida character varying(50),
    modelo_anterior character varying(100),
    marca_anterior character varying(100),
    descripcion text,
    unidad_medida character varying(30) NOT NULL,
    stock_minimo numeric(12,2) DEFAULT 0 NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    fecha_creacion timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    id_marca integer,
    id_modelo integer,
    CONSTRAINT chk_producto_condicion_llanta CHECK (((condicion_llanta)::text = ANY ((ARRAY['NUEVA'::character varying, 'REENCAUCHADA'::character varying])::text[]))),
    CONSTRAINT chk_producto_stock_minimo CHECK ((stock_minimo >= (0)::numeric)),
    CONSTRAINT producto_modelo_requiere_marca CHECK (((id_modelo IS NULL) OR (id_marca IS NOT NULL))),
    CONSTRAINT producto_pkey PRIMARY KEY (id_producto)
);

CREATE TABLE recepcion_compra (
    id_recepcion_compra integer NOT NULL,
    fecha_anulacion timestamp without time zone,
    motivo_anulacion character varying(150),
    id_factura_proveedor integer NOT NULL,
    fecha_recepcion timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    numero_comprobante character varying(100),
    observacion text,
    estado character varying(20) DEFAULT 'REGISTRADA'::character varying NOT NULL,
    CONSTRAINT chk_recepcion_estado CHECK (((estado)::text = ANY ((ARRAY['REGISTRADA'::character varying, 'ANULADA'::character varying])::text[]))),
    CONSTRAINT recepcion_compra_pkey PRIMARY KEY (id_recepcion_compra)
);

CREATE TABLE detalle_recepcion_compra (
    id_detalle_recepcion_compra integer NOT NULL,
    id_recepcion_compra integer NOT NULL,
    id_detalle_factura_proveedor integer NOT NULL,
    cantidad_recibida numeric(12,2) NOT NULL,
    observacion text,
    CONSTRAINT chk_detalle_recepcion_cantidad CHECK ((cantidad_recibida > (0)::numeric)),
    CONSTRAINT detalle_recepcion_compra_pkey PRIMARY KEY (id_detalle_recepcion_compra),
    CONSTRAINT uq_recepcion_detalle_factura UNIQUE (id_recepcion_compra, id_detalle_factura_proveedor)
);

CREATE TABLE movimiento_inventario (
    id_movimiento integer NOT NULL,
    id_producto integer NOT NULL,
    fecha timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    tipo_movimiento character varying(20) NOT NULL,
    cantidad numeric(12,2) NOT NULL,
    motivo character varying(150) NOT NULL,
    observacion text,
    id_detalle_recepcion_compra integer,
    id_detalle_mantenimiento integer,
    id_movimiento_revertido integer,
    CONSTRAINT chk_movimiento_cantidad CHECK (((((tipo_movimiento)::text = ANY ((ARRAY['ENTRADA'::character varying, 'SALIDA'::character varying])::text[])) AND (cantidad > (0)::numeric)) OR (((tipo_movimiento)::text = 'AJUSTE'::text) AND (cantidad <> (0)::numeric)))),
    CONSTRAINT chk_movimiento_no_autorreversion CHECK (((id_movimiento_revertido IS NULL) OR (id_movimiento_revertido <> id_movimiento))),
    CONSTRAINT chk_movimiento_origen_tipo CHECK ((((id_detalle_recepcion_compra IS NULL) OR ((tipo_movimiento)::text = 'ENTRADA'::text)) AND ((id_detalle_mantenimiento IS NULL) OR ((tipo_movimiento)::text = 'SALIDA'::text)))),
    CONSTRAINT chk_movimiento_tipo CHECK (((tipo_movimiento)::text = ANY ((ARRAY['ENTRADA'::character varying, 'SALIDA'::character varying, 'AJUSTE'::character varying])::text[]))),
    CONSTRAINT chk_movimiento_un_origen CHECK ((num_nonnulls(id_detalle_recepcion_compra, id_detalle_mantenimiento, id_movimiento_revertido) <= 1)),
    CONSTRAINT movimiento_inventario_pkey PRIMARY KEY (id_movimiento),
    CONSTRAINT uq_movimiento_mantenimiento UNIQUE (id_detalle_mantenimiento),
    CONSTRAINT uq_movimiento_recepcion UNIQUE (id_detalle_recepcion_compra),
    CONSTRAINT uq_movimiento_revertido UNIQUE (id_movimiento_revertido)
);


-- ============================================================
-- 09. Tablas | Seguridad y archivos
-- ============================================================

CREATE TABLE rol (
    id_rol integer NOT NULL,
    codigo character varying(30) NOT NULL,
    nombre character varying(100) NOT NULL,
    CONSTRAINT rol_codigo CHECK (((codigo)::text = ANY ((ARRAY['JEFE'::character varying, 'OPERADOR'::character varying])::text[]))),
    CONSTRAINT rol_nombre CHECK ((btrim((nombre)::text) <> ''::text)),
    CONSTRAINT rol_codigo_key UNIQUE (codigo),
    CONSTRAINT rol_pkey PRIMARY KEY (id_rol)
);

CREATE TABLE permiso (
    id_permiso integer NOT NULL,
    codigo character varying(100) NOT NULL,
    modulo character varying(50) NOT NULL,
    accion character varying(50) NOT NULL,
    exclusivo_jefe boolean DEFAULT false NOT NULL,
    CONSTRAINT permiso_codigo CHECK (((codigo)::text = (((modulo)::text || '.'::text) || (accion)::text))),
    CONSTRAINT permiso_nombres CHECK ((((modulo)::text ~ '^[a-z][a-z_]*$'::text) AND ((accion)::text ~ '^[a-z][a-z_]*$'::text))),
    CONSTRAINT permiso_codigo_key UNIQUE (codigo),
    CONSTRAINT permiso_pkey PRIMARY KEY (id_permiso)
);

CREATE TABLE rol_permiso (
    id_rol integer NOT NULL,
    id_permiso integer NOT NULL,
    CONSTRAINT rol_permiso_pkey PRIMARY KEY (id_rol, id_permiso)
);

CREATE TABLE usuario (
    correo character varying(254),
    imagen_url character varying(2048),
    id_usuario integer NOT NULL,
    nombre_usuario character varying(50) NOT NULL,
    nombre character varying(150) NOT NULL,
    password_hash text NOT NULL,
    id_rol integer NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    requiere_cambio_password boolean DEFAULT true NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    fecha_actualizacion timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT usuario_fechas CHECK ((fecha_actualizacion >= fecha_creacion)),
    CONSTRAINT usuario_nombre CHECK ((btrim((nombre)::text) <> ''::text)),
    CONSTRAINT usuario_nombre_usuario CHECK (((nombre_usuario)::text ~ '^[a-z0-9][a-z0-9._-]{2,49}$'::text)),
    CONSTRAINT usuario_password_hash CHECK ((btrim(password_hash) <> ''::text)),
    CONSTRAINT usuario_nombre_usuario_key UNIQUE (nombre_usuario),
    CONSTRAINT usuario_pkey PRIMARY KEY (id_usuario)
);

CREATE TABLE combustible_ajuste_auditoria (
    id_auditoria bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_ajuste integer NOT NULL REFERENCES combustible_ajuste(id_ajuste),
    id_vehiculo integer NOT NULL REFERENCES vehiculo(id_vehiculo),
    accion text NOT NULL CHECK (accion IN ('EDITAR','ANULAR')),
    fecha_anterior date NOT NULL, fecha_hora_anterior timestamp without time zone,
    nivel_anterior numeric(12,4) NOT NULL,
    motivo_anterior text NOT NULL, fecha_nueva date, fecha_hora_nueva timestamp without time zone,
    nivel_nuevo numeric(12,4),
    motivo_nuevo text, registrado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
    id_usuario integer REFERENCES usuario(id_usuario)
);

CREATE TABLE usuario_historial (
    id_historial bigint NOT NULL,
    id_usuario integer NOT NULL,
    id_actor integer NOT NULL,
    accion text NOT NULL,
    motivo character varying(500),
    anterior jsonb,
    posterior jsonb NOT NULL,
    fecha timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT usuario_historial_accion_check CHECK ((accion = ANY (ARRAY['CREAR'::text, 'EDITAR'::text, 'ESTADO'::text, 'RESTABLECER_PASSWORD'::text]))),
    CONSTRAINT usuario_historial_pkey PRIMARY KEY (id_historial)
);

CREATE TABLE sesion (
    id_sesion integer NOT NULL,
    id_usuario integer NOT NULL,
    token_hash bytea NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    fecha_expiracion timestamp with time zone NOT NULL,
    fecha_revocacion timestamp with time zone,
    CONSTRAINT sesion_fechas CHECK (((fecha_expiracion > fecha_creacion) AND ((fecha_revocacion IS NULL) OR (fecha_revocacion >= fecha_creacion)))),
    CONSTRAINT sesion_token_hash CHECK ((octet_length(token_hash) = 32)),
    CONSTRAINT sesion_pkey PRIMARY KEY (id_sesion),
    CONSTRAINT sesion_token_hash_key UNIQUE (token_hash)
);

CREATE TABLE autenticacion_intento (
    clave_hash bytea NOT NULL,
    intentos integer NOT NULL,
    fecha_limite timestamp with time zone NOT NULL,
    CONSTRAINT autenticacion_intento_clave_hash_check CHECK ((octet_length(clave_hash) = 32)),
    CONSTRAINT autenticacion_intento_intentos_check CHECK ((intentos > 0)),
    CONSTRAINT autenticacion_intento_pkey PRIMARY KEY (clave_hash)
);

CREATE TABLE usuario_foto (
    id_usuario integer NOT NULL,
    clave text NOT NULL,
    url text NOT NULL,
    fecha_creacion timestamp without time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT usuario_foto_clave_key UNIQUE (clave),
    CONSTRAINT usuario_foto_pkey PRIMARY KEY (id_usuario)
);

CREATE TABLE catalogo_foto (
    id_foto integer NOT NULL,
    id_chofer integer,
    id_vehiculo integer,
    id_producto integer,
    clave text NOT NULL,
    url text NOT NULL,
    fecha_creacion timestamp without time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT catalogo_foto_check CHECK ((num_nonnulls(id_chofer, id_vehiculo, id_producto) = 1)),
    CONSTRAINT catalogo_foto_clave_key UNIQUE (clave),
    CONSTRAINT catalogo_foto_id_chofer_key UNIQUE (id_chofer),
    CONSTRAINT catalogo_foto_id_producto_key UNIQUE (id_producto),
    CONSTRAINT catalogo_foto_id_vehiculo_key UNIQUE (id_vehiculo),
    CONSTRAINT catalogo_foto_pkey PRIMARY KEY (id_foto)
);

CREATE TABLE archivo_borrado_pendiente (
    clave text NOT NULL,
    disponible_desde timestamp without time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT archivo_borrado_pendiente_pkey PRIMARY KEY (clave)
);


-- ============================================================
-- 10. Tablas | Trazabilidad de migraciones
-- ============================================================

CREATE TABLE migracion_056_gasto (
    id_gasto integer NOT NULL,
    original jsonb NOT NULL,
    destino text,
    id_destino integer,
    migrado_en timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT migracion_056_gasto_pkey PRIMARY KEY (id_gasto)
);

CREATE TABLE migracion_057_viaje (
    id_viaje integer,
    original jsonb,
    costos_originales jsonb
);


-- ============================================================
-- 11. Secuencias e identidades
-- ============================================================

ALTER TABLE abastecimiento_combustible ALTER COLUMN id_abastecimiento_combustible ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME abastecimiento_combustible_id_abastecimiento_combustible_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE banco ALTER COLUMN id_banco ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME banco_id_banco_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE SEQUENCE catalogo_foto_id_foto_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER TABLE categoria_producto ALTER COLUMN id_categoria ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME categoria_producto_id_categoria_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE chofer ALTER COLUMN id_chofer ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME chofer_id_chofer_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE SEQUENCE ciudad_id_ciudad_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER TABLE combustible_ajuste ALTER COLUMN id_ajuste ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME combustible_ajuste_id_ajuste_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE combustible_desembolso_historico ALTER COLUMN id_combustible_historico ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME combustible_desembolso_historico_id_combustible_historico_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE configuracion_combustible ALTER COLUMN id_configuracion_combustible ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME configuracion_combustible_id_configuracion_combustible_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE configuracion_peaje_trayecto ALTER COLUMN id_configuracion_peaje_trayecto ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME configuracion_peaje_trayecto_id_configuracion_peaje_trayect_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE configuracion_remuneracion ALTER COLUMN id_configuracion_remuneracion ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME configuracion_remuneracion_id_configuracion_remuneracion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE configuracion_viatico ALTER COLUMN id_configuracion_viatico ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME configuracion_viatico_id_configuracion_viatico_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE costo_resolucion ALTER COLUMN id_resolucion ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME costo_resolucion_id_resolucion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE costo_resolucion_legado ALTER COLUMN id_legado ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME costo_resolucion_legado_id_legado_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE costo_viaje ALTER COLUMN id_costo ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME costo_viaje_id_costo_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE cumplimiento_plan_mantenimiento ALTER COLUMN id_cumplimiento_plan_mantenimiento ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME cumplimiento_plan_mantenimien_id_cumplimiento_plan_mantenim_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE detalle_factura_proveedor ALTER COLUMN id_detalle_factura_proveedor ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME detalle_factura_proveedor_id_detalle_factura_proveedor_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE detalle_liquidacion ALTER COLUMN id_detalle_liquidacion ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME detalle_liquidacion_id_detalle_liquidacion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE detalle_mantenimiento ALTER COLUMN id_detalle_mantenimiento ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME detalle_mantenimiento_id_detalle_mantenimiento_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE detalle_recepcion_compra ALTER COLUMN id_detalle_recepcion_compra ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME detalle_recepcion_compra_id_detalle_recepcion_compra_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE detalle_viaje ALTER COLUMN id_detalle_viaje ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME detalle_viaje_id_detalle_viaje_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE SEQUENCE empresa_id_empresa_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER TABLE factura ALTER COLUMN id_factura ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME factura_id_factura_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE factura_proveedor ALTER COLUMN id_factura_proveedor ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME factura_proveedor_id_factura_proveedor_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE feriado ALTER COLUMN id_feriado ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME feriado_id_feriado_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE gasolinera ALTER COLUMN id_gasolinera ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME gasolinera_id_gasolinera_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE gasto ALTER COLUMN id_gasto ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME gasto_id_gasto_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE SEQUENCE liquidacion_estado_historial_id_historial_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER TABLE liquidacion ALTER COLUMN id_liquidacion ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME liquidacion_id_liquidacion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE mantenimiento_historial ALTER COLUMN id_historial ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME mantenimiento_historial_id_historial_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE mantenimiento ALTER COLUMN id_mantenimiento ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME mantenimiento_id_mantenimiento_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE SEQUENCE marca_id_marca_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER TABLE modalidad_tarifa_gasolinera ALTER COLUMN id_modalidad_tarifa ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME modalidad_tarifa_gasolinera_id_modalidad_tarifa_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE SEQUENCE modelo_id_modelo_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER TABLE movimiento_inventario ALTER COLUMN id_movimiento ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME movimiento_inventario_id_movimiento_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE pago ALTER COLUMN id_pago ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME pago_id_pago_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE pago_mantenimiento_directo ALTER COLUMN id_pago_mantenimiento ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME pago_mantenimiento_directo_id_pago_mantenimiento_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE pago_proveedor ALTER COLUMN id_pago_proveedor ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME pago_proveedor_id_pago_proveedor_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE permiso ALTER COLUMN id_permiso ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME permiso_id_permiso_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE plan_mantenimiento_vehiculo ALTER COLUMN id_plan_mantenimiento_vehiculo ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME plan_mantenimiento_vehiculo_id_plan_mantenimiento_vehiculo_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE producto ALTER COLUMN id_producto ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME producto_id_producto_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE producto_transportado ALTER COLUMN id_producto_transportado ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME producto_transportado_id_producto_transportado_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE proveedor ALTER COLUMN id_proveedor ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME proveedor_id_proveedor_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE SEQUENCE provincia_id_provincia_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER TABLE recepcion_compra ALTER COLUMN id_recepcion_compra ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME recepcion_compra_id_recepcion_compra_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE remuneracion_chofer ALTER COLUMN id_remuneracion_chofer ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME remuneracion_chofer_id_remuneracion_chofer_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE rol ALTER COLUMN id_rol ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME rol_id_rol_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE sesion ALTER COLUMN id_sesion ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME sesion_id_sesion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE tarifa_capacidad ALTER COLUMN id_tarifa_capacidad ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME tarifa_capacidad_id_tarifa_capacidad_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE tarifa ALTER COLUMN id_tarifa ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME tarifa_id_tarifa_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE terminal ALTER COLUMN id_terminal ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME terminal_id_terminal_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE tramo_viaje ALTER COLUMN id_tramo_viaje ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME tramo_viaje_id_tramo_viaje_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE trayecto ALTER COLUMN id_trayecto ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME trayecto_id_trayecto_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE usuario_historial ALTER COLUMN id_historial ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME usuario_historial_id_historial_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE usuario ALTER COLUMN id_usuario ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME usuario_id_usuario_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE vehiculo ALTER COLUMN id_vehiculo ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME vehiculo_id_vehiculo_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE viaje_historial ALTER COLUMN id_historial ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME viaje_historial_id_historial_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE viaje ALTER COLUMN id_viaje ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME viaje_id_viaje_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER TABLE viatico_chofer ALTER COLUMN id_viatico_chofer ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME viatico_chofer_id_viatico_chofer_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

ALTER SEQUENCE catalogo_foto_id_foto_seq OWNED BY catalogo_foto.id_foto;

ALTER SEQUENCE ciudad_id_ciudad_seq OWNED BY ciudad.id_ciudad;

ALTER SEQUENCE empresa_id_empresa_seq OWNED BY empresa.id_empresa;

ALTER SEQUENCE liquidacion_estado_historial_id_historial_seq OWNED BY liquidacion_estado_historial.id_historial;

ALTER SEQUENCE marca_id_marca_seq OWNED BY marca.id_marca;

ALTER SEQUENCE modelo_id_modelo_seq OWNED BY modelo.id_modelo;

ALTER SEQUENCE provincia_id_provincia_seq OWNED BY provincia.id_provincia;

ALTER TABLE ONLY catalogo_foto ALTER COLUMN id_foto SET DEFAULT nextval('catalogo_foto_id_foto_seq'::regclass);

ALTER TABLE ONLY ciudad ALTER COLUMN id_ciudad SET DEFAULT nextval('ciudad_id_ciudad_seq'::regclass);

ALTER TABLE ONLY empresa ALTER COLUMN id_empresa SET DEFAULT nextval('empresa_id_empresa_seq'::regclass);

ALTER TABLE ONLY liquidacion_estado_historial ALTER COLUMN id_historial SET DEFAULT nextval('liquidacion_estado_historial_id_historial_seq'::regclass);

ALTER TABLE ONLY marca ALTER COLUMN id_marca SET DEFAULT nextval('marca_id_marca_seq'::regclass);

ALTER TABLE ONLY modelo ALTER COLUMN id_modelo SET DEFAULT nextval('modelo_id_modelo_seq'::regclass);

ALTER TABLE ONLY provincia ALTER COLUMN id_provincia SET DEFAULT nextval('provincia_id_provincia_seq'::regclass);


-- ============================================================
-- 12. Comentarios de columnas
-- ============================================================

COMMENT ON COLUMN sesion.token_hash IS 'Resumen de 32 bytes del token; nunca el token de la cookie.';

COMMENT ON COLUMN usuario.password_hash IS 'Hash scrypt con parámetros y sal; nunca contraseña en texto plano.';

COMMENT ON COLUMN vehiculo.capacidad_transporte IS 'Capacidad de carga del tanquero en galones';

COMMENT ON COLUMN vehiculo.capacidad_combustible IS 'Capacidad del tanque que alimenta el motor, en galones estadounidenses; NULL si se desconoce';


-- ============================================================
-- 13. Vistas
-- ============================================================

CREATE VIEW combustible_adquisicion AS
 SELECT abastecimiento_combustible.id_vehiculo,
    abastecimiento_combustible.fecha_hora AS fecha,
    abastecimiento_combustible.monto,
    abastecimiento_combustible.estado
   FROM abastecimiento_combustible
UNION ALL
 SELECT combustible_desembolso_historico.id_vehiculo,
    combustible_desembolso_historico.fecha,
    combustible_desembolso_historico.monto,
    combustible_desembolso_historico.estado
   FROM combustible_desembolso_historico;

CREATE TABLE combustible_ajuste_recalculo (
    id_ajuste integer PRIMARY KEY REFERENCES combustible_ajuste(id_ajuste) ON DELETE CASCADE,
    movimientos_previos_del_dia numeric NOT NULL,
    saldo_anterior numeric
);

CREATE FUNCTION completar_instante_abastecimiento() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE FUNCTION completar_instante_ajuste_combustible() RETURNS trigger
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

CREATE FUNCTION saldo_combustible_hasta(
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

CREATE OR REPLACE FUNCTION validar_capacidad_combustible_vehiculo() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE VIEW combustible_movimiento AS
 SELECT c.id_vehiculo,
    c.fecha_inicio AS fecha,
    'APERTURA'::text AS tipo,
    c.id_vehiculo AS referencia,
    (c.saldo_inicial)::numeric AS galones,
    'Saldo inicial'::text AS descripcion
   FROM combustible_control c
UNION ALL
 SELECT a.id_vehiculo,
    a.fecha_hora AS fecha,
    'ABASTECIMIENTO'::text AS tipo,
    a.id_abastecimiento_combustible AS referencia,
    a.galones,
    ('Factura '::text || (COALESCE(a.numero_comprobante, '—'::character varying))::text) AS descripcion
   FROM (abastecimiento_combustible a
     JOIN combustible_control c ON ((c.id_vehiculo = a.id_vehiculo)))
  WHERE ((a.estado = 'REGISTRADO'::text) AND (a.fecha_hora >= c.fecha_inicio))
UNION ALL
 SELECT v.id_vehiculo,
    v.fecha_inicio AS fecha,
    'CONSUMO ESTIMADO'::text AS tipo,
    v.id_viaje AS referencia,
    (- cv.galones_estimados) AS galones,
    ('Viaje '::text || v.id_viaje) AS descripcion
   FROM ((viaje v
     JOIN costo_viaje cv USING (id_viaje))
     JOIN combustible_control c ON ((c.id_vehiculo = v.id_vehiculo)))
  WHERE ((((v.estado)::text = 'REGISTRADO'::text) OR v.conservar_costos) AND ((cv.tipo_costo)::text = 'COMBUSTIBLE'::text) AND (v.fecha_inicio >= c.fecha_inicio))
UNION ALL
 SELECT a.id_vehiculo,
    a.fecha,
    'AJUSTE'::text AS tipo,
    a.id_ajuste AS referencia,
    a.nivel_real - COALESCE(r.saldo_anterior, a.saldo_anterior) AS galones,
    a.motivo AS descripcion
   FROM combustible_ajuste a JOIN combustible_control c USING (id_vehiculo)
   LEFT JOIN combustible_ajuste_recalculo r USING (id_ajuste)
   WHERE a.fecha >= c.fecha_inicio AND a.anulado_en IS NULL;

ALTER TABLE costo_resolucion_legado ADD COLUMN id_viaje_referencia integer REFERENCES viaje(id_viaje);
CREATE INDEX ix_gasto_id_categoria_gasto ON gasto(id_categoria_gasto);

CREATE TABLE fecha_reconocimiento_costo_legado (
    origen text PRIMARY KEY,
    fecha date NOT NULL
);

-- Referencia estable del lote de abril, disponible también antes de reimportar el libro.
INSERT INTO fecha_reconocimiento_costo_legado (origen, fecha)
VALUES ('2026-04:PEAJE:1834:0', DATE '2026-04-06')
ON CONFLICT (origen) DO NOTHING;

CREATE VIEW costo_real_operativo AS
WITH importes_reubicados AS (
    SELECT l.id_resolucion, f.fecha, SUM(l.monto) AS monto
    FROM costo_resolucion_legado l
    JOIN fecha_reconocimiento_costo_legado f USING (origen)
    WHERE l.estado = 'REGISTRADO'
    GROUP BY l.id_resolucion, f.fecha
), resoluciones AS (
    SELECT r.id_resolucion,
        CASE WHEN r.id_viaje IS NULL THEN 'VIATICO'::text ELSE 'PEAJE'::text END AS tipo,
        COALESCE(v.fecha_inicio, vc.fecha) AS fecha,
        r.importe_real, v.id_vehiculo, r.id_viaje, r.id_viatico_chofer
    FROM costo_resolucion r
    LEFT JOIN viaje v USING (id_viaje)
    LEFT JOIN viatico_chofer vc USING (id_viatico_chofer)
    WHERE r.estado = 'VIGENTE'
)
SELECT r.tipo, r.fecha, (r.importe_real - COALESCE(i.monto, 0))::numeric(14,2) AS monto,
    r.id_vehiculo, r.id_viaje, r.id_viatico_chofer
FROM resoluciones r
LEFT JOIN (
    SELECT id_resolucion, SUM(monto) AS monto FROM importes_reubicados GROUP BY id_resolucion
) i USING (id_resolucion)
WHERE i.id_resolucion IS NULL OR r.importe_real <> i.monto
UNION ALL
SELECT r.tipo, i.fecha, i.monto::numeric(14,2), r.id_vehiculo, r.id_viaje, r.id_viatico_chofer
FROM resoluciones r JOIN importes_reubicados i USING (id_resolucion)
UNION ALL
 SELECT 'MANTENIMIENTO'::text AS tipo,
    mantenimiento.fecha_inicio AS fecha,
    mantenimiento.monto,
    mantenimiento.id_vehiculo,
    NULL::integer AS id_viaje,
    NULL::integer AS id_viatico_chofer
   FROM mantenimiento
  WHERE ((mantenimiento.estado)::text = 'REGISTRADO'::text)
UNION ALL
 SELECT 'COMBUSTIBLE'::text AS tipo,
    combustible_adquisicion.fecha,
    combustible_adquisicion.monto,
    combustible_adquisicion.id_vehiculo,
    NULL::integer AS id_viaje,
    NULL::integer AS id_viatico_chofer
   FROM combustible_adquisicion
  WHERE (combustible_adquisicion.estado = 'REGISTRADO'::text)
UNION ALL
 SELECT 'OPERATIVO'::text AS tipo,
    gasto.fecha,
    gasto.monto,
    gasto.id_vehiculo,
    NULL::integer AS id_viaje,
    NULL::integer AS id_viatico_chofer
   FROM gasto
  WHERE ((gasto.estado)::text = 'REGISTRADO'::text);

CREATE VIEW desembolso_directo AS
 SELECT 'ADICIONAL'::text AS concepto,
    gasto.fecha,
    gasto.monto,
    gasto.id_vehiculo
   FROM gasto
  WHERE ((gasto.estado)::text = 'REGISTRADO'::text)
UNION ALL
 SELECT 'MANTENIMIENTO'::text AS concepto,
    p.fecha,
    p.monto,
    m.id_vehiculo
   FROM (pago_mantenimiento_directo p
     JOIN mantenimiento m USING (id_mantenimiento))
  WHERE (p.estado = 'REGISTRADO'::text)
UNION ALL
 SELECT 'COMBUSTIBLE'::text AS concepto,
    combustible_desembolso_historico.fecha,
    combustible_desembolso_historico.monto,
    combustible_desembolso_historico.id_vehiculo
   FROM combustible_desembolso_historico
  WHERE (combustible_desembolso_historico.estado = 'REGISTRADO'::text)
UNION ALL
 SELECT 'COMBUSTIBLE'::text AS concepto,
    a.fecha_hora AS fecha,
    a.monto,
    a.id_vehiculo
   FROM abastecimiento_combustible a
  WHERE ((a.estado = 'REGISTRADO'::text) AND a.pago_directo_historico AND (NOT (EXISTS ( SELECT 1
           FROM abastecimiento_factura af
          WHERE (af.id_abastecimiento_combustible = a.id_abastecimiento_combustible)))))
UNION ALL
 SELECT
        CASE
            WHEN (r.id_viaje IS NULL) THEN 'VIATICO'::text
            ELSE 'PEAJE'::text
        END AS concepto,
    l.fecha,
    l.monto,
    l.id_vehiculo
   FROM (costo_resolucion_legado l
     JOIN costo_resolucion r USING (id_resolucion))
  WHERE ((l.estado = 'REGISTRADO'::text) AND (r.estado = 'VIGENTE'::text) AND (r.id_factura_proveedor IS NULL));

CREATE VIEW mantenimiento_pago AS
 SELECT ('DIRECTO:'::text || p.id_pago_mantenimiento) AS clave,
    p.id_pago_mantenimiento,
    NULL::integer AS id_pago_proveedor,
    p.id_mantenimiento,
    p.fecha,
    p.monto,
    p.numero_comprobante,
    p.estado,
    p.fecha_anulacion,
    p.motivo_anulacion
   FROM pago_mantenimiento_directo p
UNION ALL
 SELECT ('PROVEEDOR:'::text || p.id_pago_proveedor) AS clave,
    NULL::integer AS id_pago_mantenimiento,
    p.id_pago_proveedor,
    m.id_mantenimiento,
    p.fecha_pago AS fecha,
    p.monto,
    p.numero_comprobante,
    p.estado,
    p.fecha_anulacion,
    p.motivo_anulacion
   FROM (mantenimiento m
     JOIN pago_proveedor p USING (id_factura_proveedor));


-- ============================================================
-- 14. Datos iniciales
-- ============================================================

INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (1, 'viajes.consultar', 'viajes', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (2, 'viajes.crear', 'viajes', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (3, 'viajes.editar', 'viajes', 'editar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (4, 'viajes.anular', 'viajes', 'anular', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (5, 'compras.consultar', 'compras', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (6, 'compras.crear', 'compras', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (7, 'compras.anular', 'compras', 'anular', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (8, 'recepciones.consultar', 'recepciones', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (9, 'recepciones.crear', 'recepciones', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (10, 'recepciones.anular', 'recepciones', 'anular', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (11, 'inventario.consultar', 'inventario', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (12, 'inventario.ajustar', 'inventario', 'ajustar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (13, 'inventario.revertir', 'inventario', 'revertir', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (14, 'mantenimientos.consultar', 'mantenimientos', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (15, 'mantenimientos.crear', 'mantenimientos', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (16, 'mantenimientos.finalizar', 'mantenimientos', 'finalizar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (17, 'mantenimientos.anular', 'mantenimientos', 'anular', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (18, 'mantenimientos.registrar_cumplimientos', 'mantenimientos', 'registrar_cumplimientos', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (19, 'planes_mantenimiento.consultar', 'planes_mantenimiento', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (20, 'planes_mantenimiento.crear', 'planes_mantenimiento', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (21, 'planes_mantenimiento.editar', 'planes_mantenimiento', 'editar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (22, 'planes_mantenimiento.eliminar', 'planes_mantenimiento', 'eliminar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (23, 'gastos.consultar', 'gastos', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (24, 'gastos.crear', 'gastos', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (25, 'gastos.anular', 'gastos', 'anular', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (26, 'abastecimientos.consultar', 'abastecimientos', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (27, 'abastecimientos.crear', 'abastecimientos', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (28, 'abastecimientos.anular', 'abastecimientos', 'anular', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (29, 'pagos_proveedor.consultar', 'pagos_proveedor', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (30, 'pagos_proveedor.crear', 'pagos_proveedor', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (31, 'pagos_proveedor.anular', 'pagos_proveedor', 'anular', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (32, 'catalogos.consultar', 'catalogos', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (33, 'catalogos.crear', 'catalogos', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (34, 'catalogos.editar', 'catalogos', 'editar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (35, 'catalogos.eliminar', 'catalogos', 'eliminar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (36, 'informes.consultar', 'informes', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (37, 'remuneraciones.consultar', 'remuneraciones', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (38, 'remuneraciones.generar', 'remuneraciones', 'generar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (39, 'tarifas.consultar', 'tarifas', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (40, 'tarifas.crear', 'tarifas', 'crear', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (41, 'tarifas.editar', 'tarifas', 'editar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (42, 'tarifas.eliminar', 'tarifas', 'eliminar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (43, 'configuraciones.consultar', 'configuraciones', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (44, 'configuraciones.crear', 'configuraciones', 'crear', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (45, 'configuraciones.editar', 'configuraciones', 'editar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (46, 'configuraciones.eliminar', 'configuraciones', 'eliminar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (47, 'usuarios.consultar', 'usuarios', 'consultar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (48, 'usuarios.crear', 'usuarios', 'crear', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (49, 'usuarios.editar', 'usuarios', 'editar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (50, 'usuarios.desactivar', 'usuarios', 'desactivar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (51, 'usuarios.restablecer_credenciales', 'usuarios', 'restablecer_credenciales', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (52, 'roles.consultar', 'roles', 'consultar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (53, 'roles.asignar', 'roles', 'asignar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (54, 'permisos.consultar', 'permisos', 'consultar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (55, 'permisos.asignar', 'permisos', 'asignar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (56, 'cierres.consultar', 'cierres', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (57, 'cierres.cerrar', 'cierres', 'cerrar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (58, 'cierres.reabrir', 'cierres', 'reabrir', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (59, 'importaciones.consultar', 'importaciones', 'consultar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (60, 'importaciones.ejecutar', 'importaciones', 'ejecutar', true);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (61, 'liquidaciones.consultar', 'liquidaciones', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (62, 'liquidaciones.crear', 'liquidaciones', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (63, 'liquidaciones.editar', 'liquidaciones', 'editar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (64, 'liquidaciones.enviar', 'liquidaciones', 'enviar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (65, 'liquidaciones.confirmar', 'liquidaciones', 'confirmar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (66, 'liquidaciones.anular', 'liquidaciones', 'anular', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (67, 'liquidaciones.eliminar', 'liquidaciones', 'eliminar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (68, 'facturas_cliente.consultar', 'facturas_cliente', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (69, 'facturas_cliente.crear', 'facturas_cliente', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (70, 'facturas_cliente.anular', 'facturas_cliente', 'anular', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (71, 'cobros_cliente.consultar', 'cobros_cliente', 'consultar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (72, 'cobros_cliente.crear', 'cobros_cliente', 'crear', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (73, 'cobros_cliente.anular', 'cobros_cliente', 'anular', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (74, 'mantenimientos.pagar', 'mantenimientos', 'pagar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (75, 'mantenimientos.editar', 'mantenimientos', 'editar', false);
INSERT INTO permiso OVERRIDING SYSTEM VALUE VALUES (76, 'mantenimientos.historial', 'mantenimientos', 'historial', false);

INSERT INTO rol OVERRIDING SYSTEM VALUE VALUES (1, 'JEFE', 'Jefe');
INSERT INTO rol OVERRIDING SYSTEM VALUE VALUES (2, 'OPERADOR', 'Operador');

INSERT INTO rol_permiso VALUES (1, 1);
INSERT INTO rol_permiso VALUES (1, 2);
INSERT INTO rol_permiso VALUES (1, 3);
INSERT INTO rol_permiso VALUES (1, 4);
INSERT INTO rol_permiso VALUES (1, 5);
INSERT INTO rol_permiso VALUES (1, 6);
INSERT INTO rol_permiso VALUES (1, 7);
INSERT INTO rol_permiso VALUES (1, 8);
INSERT INTO rol_permiso VALUES (1, 9);
INSERT INTO rol_permiso VALUES (1, 10);
INSERT INTO rol_permiso VALUES (1, 11);
INSERT INTO rol_permiso VALUES (1, 12);
INSERT INTO rol_permiso VALUES (1, 13);
INSERT INTO rol_permiso VALUES (1, 14);
INSERT INTO rol_permiso VALUES (1, 15);
INSERT INTO rol_permiso VALUES (1, 16);
INSERT INTO rol_permiso VALUES (1, 17);
INSERT INTO rol_permiso VALUES (1, 18);
INSERT INTO rol_permiso VALUES (1, 19);
INSERT INTO rol_permiso VALUES (1, 20);
INSERT INTO rol_permiso VALUES (1, 21);
INSERT INTO rol_permiso VALUES (1, 22);
INSERT INTO rol_permiso VALUES (1, 23);
INSERT INTO rol_permiso VALUES (1, 24);
INSERT INTO rol_permiso VALUES (1, 25);
INSERT INTO rol_permiso VALUES (1, 26);
INSERT INTO rol_permiso VALUES (1, 27);
INSERT INTO rol_permiso VALUES (1, 28);
INSERT INTO rol_permiso VALUES (1, 29);
INSERT INTO rol_permiso VALUES (1, 30);
INSERT INTO rol_permiso VALUES (1, 31);
INSERT INTO rol_permiso VALUES (1, 32);
INSERT INTO rol_permiso VALUES (1, 33);
INSERT INTO rol_permiso VALUES (1, 34);
INSERT INTO rol_permiso VALUES (1, 35);
INSERT INTO rol_permiso VALUES (1, 36);
INSERT INTO rol_permiso VALUES (1, 37);
INSERT INTO rol_permiso VALUES (1, 38);
INSERT INTO rol_permiso VALUES (1, 39);
INSERT INTO rol_permiso VALUES (1, 40);
INSERT INTO rol_permiso VALUES (1, 41);
INSERT INTO rol_permiso VALUES (1, 42);
INSERT INTO rol_permiso VALUES (1, 43);
INSERT INTO rol_permiso VALUES (1, 44);
INSERT INTO rol_permiso VALUES (1, 45);
INSERT INTO rol_permiso VALUES (1, 46);
INSERT INTO rol_permiso VALUES (1, 47);
INSERT INTO rol_permiso VALUES (1, 48);
INSERT INTO rol_permiso VALUES (1, 49);
INSERT INTO rol_permiso VALUES (1, 50);
INSERT INTO rol_permiso VALUES (1, 51);
INSERT INTO rol_permiso VALUES (1, 52);
INSERT INTO rol_permiso VALUES (1, 53);
INSERT INTO rol_permiso VALUES (1, 54);
INSERT INTO rol_permiso VALUES (1, 55);
INSERT INTO rol_permiso VALUES (1, 56);
INSERT INTO rol_permiso VALUES (1, 57);
INSERT INTO rol_permiso VALUES (1, 58);
INSERT INTO rol_permiso VALUES (1, 59);
INSERT INTO rol_permiso VALUES (1, 60);
INSERT INTO rol_permiso VALUES (2, 1);
INSERT INTO rol_permiso VALUES (2, 2);
INSERT INTO rol_permiso VALUES (2, 3);
INSERT INTO rol_permiso VALUES (2, 4);
INSERT INTO rol_permiso VALUES (2, 5);
INSERT INTO rol_permiso VALUES (2, 6);
INSERT INTO rol_permiso VALUES (2, 7);
INSERT INTO rol_permiso VALUES (2, 8);
INSERT INTO rol_permiso VALUES (2, 9);
INSERT INTO rol_permiso VALUES (2, 10);
INSERT INTO rol_permiso VALUES (2, 11);
INSERT INTO rol_permiso VALUES (2, 12);
INSERT INTO rol_permiso VALUES (2, 13);
INSERT INTO rol_permiso VALUES (2, 14);
INSERT INTO rol_permiso VALUES (2, 15);
INSERT INTO rol_permiso VALUES (2, 16);
INSERT INTO rol_permiso VALUES (2, 17);
INSERT INTO rol_permiso VALUES (2, 18);
INSERT INTO rol_permiso VALUES (2, 19);
INSERT INTO rol_permiso VALUES (2, 20);
INSERT INTO rol_permiso VALUES (2, 21);
INSERT INTO rol_permiso VALUES (2, 22);
INSERT INTO rol_permiso VALUES (2, 23);
INSERT INTO rol_permiso VALUES (2, 24);
INSERT INTO rol_permiso VALUES (2, 25);
INSERT INTO rol_permiso VALUES (2, 26);
INSERT INTO rol_permiso VALUES (2, 27);
INSERT INTO rol_permiso VALUES (2, 28);
INSERT INTO rol_permiso VALUES (2, 29);
INSERT INTO rol_permiso VALUES (2, 30);
INSERT INTO rol_permiso VALUES (2, 31);
INSERT INTO rol_permiso VALUES (2, 32);
INSERT INTO rol_permiso VALUES (2, 33);
INSERT INTO rol_permiso VALUES (2, 34);
INSERT INTO rol_permiso VALUES (2, 35);
INSERT INTO rol_permiso VALUES (2, 36);
INSERT INTO rol_permiso VALUES (2, 37);
INSERT INTO rol_permiso VALUES (2, 38);
INSERT INTO rol_permiso VALUES (2, 39);
INSERT INTO rol_permiso VALUES (2, 43);
INSERT INTO rol_permiso VALUES (2, 56);
INSERT INTO rol_permiso VALUES (1, 61);
INSERT INTO rol_permiso VALUES (1, 62);
INSERT INTO rol_permiso VALUES (1, 63);
INSERT INTO rol_permiso VALUES (1, 64);
INSERT INTO rol_permiso VALUES (1, 65);
INSERT INTO rol_permiso VALUES (1, 66);
INSERT INTO rol_permiso VALUES (1, 67);
INSERT INTO rol_permiso VALUES (2, 61);
INSERT INTO rol_permiso VALUES (2, 62);
INSERT INTO rol_permiso VALUES (2, 63);
INSERT INTO rol_permiso VALUES (2, 64);
INSERT INTO rol_permiso VALUES (2, 65);
INSERT INTO rol_permiso VALUES (2, 66);
INSERT INTO rol_permiso VALUES (2, 67);
INSERT INTO rol_permiso VALUES (1, 68);
INSERT INTO rol_permiso VALUES (2, 68);
INSERT INTO rol_permiso VALUES (1, 69);
INSERT INTO rol_permiso VALUES (2, 69);
INSERT INTO rol_permiso VALUES (1, 70);
INSERT INTO rol_permiso VALUES (2, 70);
INSERT INTO rol_permiso VALUES (1, 71);
INSERT INTO rol_permiso VALUES (2, 71);
INSERT INTO rol_permiso VALUES (1, 72);
INSERT INTO rol_permiso VALUES (2, 72);
INSERT INTO rol_permiso VALUES (1, 73);
INSERT INTO rol_permiso VALUES (2, 73);
INSERT INTO rol_permiso VALUES (1, 74);
INSERT INTO rol_permiso VALUES (2, 74);
INSERT INTO rol_permiso VALUES (1, 75);
INSERT INTO rol_permiso VALUES (1, 76);
INSERT INTO rol_permiso VALUES (2, 75);
INSERT INTO rol_permiso VALUES (2, 76);


-- ============================================================
-- 15. Estado inicial de secuencias
-- ============================================================

SELECT pg_catalog.setval('abastecimiento_combustible_id_abastecimiento_combustible_seq', 1, false);

SELECT pg_catalog.setval('banco_id_banco_seq', 1, false);

SELECT pg_catalog.setval('catalogo_foto_id_foto_seq', 1, false);

SELECT pg_catalog.setval('categoria_producto_id_categoria_seq', 1, false);

SELECT pg_catalog.setval('chofer_id_chofer_seq', 1, false);

SELECT pg_catalog.setval('ciudad_id_ciudad_seq', 1, false);

SELECT pg_catalog.setval('combustible_ajuste_id_ajuste_seq', 1, false);

SELECT pg_catalog.setval('combustible_desembolso_historico_id_combustible_historico_seq', 1, false);

SELECT pg_catalog.setval('configuracion_combustible_id_configuracion_combustible_seq', 1, false);

SELECT pg_catalog.setval('configuracion_peaje_trayecto_id_configuracion_peaje_trayect_seq', 1, false);

SELECT pg_catalog.setval('configuracion_remuneracion_id_configuracion_remuneracion_seq', 1, false);

SELECT pg_catalog.setval('configuracion_viatico_id_configuracion_viatico_seq', 1, false);

SELECT pg_catalog.setval('costo_resolucion_id_resolucion_seq', 1, false);

SELECT pg_catalog.setval('costo_resolucion_legado_id_legado_seq', 1, false);

SELECT pg_catalog.setval('costo_viaje_id_costo_seq', 1, false);

SELECT pg_catalog.setval('cumplimiento_plan_mantenimien_id_cumplimiento_plan_mantenim_seq', 1, false);

SELECT pg_catalog.setval('detalle_factura_proveedor_id_detalle_factura_proveedor_seq', 1, false);

SELECT pg_catalog.setval('detalle_liquidacion_id_detalle_liquidacion_seq', 1, false);

SELECT pg_catalog.setval('detalle_mantenimiento_id_detalle_mantenimiento_seq', 1, false);

SELECT pg_catalog.setval('detalle_recepcion_compra_id_detalle_recepcion_compra_seq', 1, false);

SELECT pg_catalog.setval('detalle_viaje_id_detalle_viaje_seq', 1, false);

SELECT pg_catalog.setval('empresa_id_empresa_seq', 1, false);

SELECT pg_catalog.setval('factura_id_factura_seq', 1, false);

SELECT pg_catalog.setval('factura_proveedor_id_factura_proveedor_seq', 1, false);

SELECT pg_catalog.setval('feriado_id_feriado_seq', 1, false);

SELECT pg_catalog.setval('gasolinera_id_gasolinera_seq', 1, false);

SELECT pg_catalog.setval('gasto_id_gasto_seq', 1, false);

SELECT pg_catalog.setval('liquidacion_estado_historial_id_historial_seq', 1, false);

SELECT pg_catalog.setval('liquidacion_id_liquidacion_seq', 1, false);

SELECT pg_catalog.setval('mantenimiento_historial_id_historial_seq', 1, false);

SELECT pg_catalog.setval('mantenimiento_id_mantenimiento_seq', 1, false);

SELECT pg_catalog.setval('marca_id_marca_seq', 1, false);

SELECT pg_catalog.setval('modalidad_tarifa_gasolinera_id_modalidad_tarifa_seq', 1, false);

SELECT pg_catalog.setval('modelo_id_modelo_seq', 1, false);

SELECT pg_catalog.setval('movimiento_inventario_id_movimiento_seq', 1, false);

SELECT pg_catalog.setval('pago_id_pago_seq', 1, false);

SELECT pg_catalog.setval('pago_mantenimiento_directo_id_pago_mantenimiento_seq', 1, false);

SELECT pg_catalog.setval('pago_proveedor_id_pago_proveedor_seq', 1, false);

SELECT pg_catalog.setval('permiso_id_permiso_seq', 76, true);

SELECT pg_catalog.setval('plan_mantenimiento_vehiculo_id_plan_mantenimiento_vehiculo_seq', 1, false);

SELECT pg_catalog.setval('producto_id_producto_seq', 1, false);

SELECT pg_catalog.setval('producto_transportado_id_producto_transportado_seq', 1, false);

SELECT pg_catalog.setval('proveedor_id_proveedor_seq', 1, false);

SELECT pg_catalog.setval('provincia_id_provincia_seq', 1, false);

SELECT pg_catalog.setval('recepcion_compra_id_recepcion_compra_seq', 1, false);

SELECT pg_catalog.setval('remuneracion_chofer_id_remuneracion_chofer_seq', 1, false);

SELECT pg_catalog.setval('rol_id_rol_seq', 2, true);

SELECT pg_catalog.setval('sesion_id_sesion_seq', 1, false);

SELECT pg_catalog.setval('tarifa_capacidad_id_tarifa_capacidad_seq', 1, false);

SELECT pg_catalog.setval('tarifa_id_tarifa_seq', 1, false);

SELECT pg_catalog.setval('terminal_id_terminal_seq', 1, false);

SELECT pg_catalog.setval('tramo_viaje_id_tramo_viaje_seq', 1, false);

SELECT pg_catalog.setval('trayecto_id_trayecto_seq', 1, false);

SELECT pg_catalog.setval('usuario_historial_id_historial_seq', 1, false);

SELECT pg_catalog.setval('usuario_id_usuario_seq', 1, false);

SELECT pg_catalog.setval('vehiculo_id_vehiculo_seq', 1, false);

SELECT pg_catalog.setval('viaje_historial_id_historial_seq', 1, false);

SELECT pg_catalog.setval('viaje_id_viaje_seq', 1, false);

SELECT pg_catalog.setval('viatico_chofer_id_viatico_chofer_seq', 1, false);


-- ============================================================
-- 16. Índices
-- ============================================================

CREATE INDEX combustible_ajuste_vehiculo ON combustible_ajuste USING btree (id_vehiculo, fecha);

CREATE UNIQUE INDEX costo_resolucion_viaje ON costo_resolucion USING btree (id_viaje) WHERE (estado = 'VIGENTE'::text);

CREATE UNIQUE INDEX costo_resolucion_viatico ON costo_resolucion USING btree (id_viatico_chofer) WHERE (estado = 'VIGENTE'::text);

CREATE INDEX factura_empresa_idx ON factura USING btree (id_empresa);

CREATE UNIQUE INDEX factura_fuente_unica ON factura USING btree (huella_origen, hoja_origen, fila_origen) WHERE historico;

CREATE UNIQUE INDEX factura_liquidacion_vigente ON factura_liquidacion USING btree (id_liquidacion) WHERE vigente;

CREATE UNIQUE INDEX factura_proveedor_fuente_unica ON factura_proveedor USING btree (huella_origen, hoja_origen, fila_origen) WHERE historico;

CREATE INDEX gasolinera_empresa_idx ON gasolinera USING btree (id_empresa);

CREATE INDEX idx_abastecimiento_vehiculo_fecha ON abastecimiento_combustible USING btree (id_vehiculo, fecha_hora);

CREATE INDEX idx_autenticacion_intento_limite ON autenticacion_intento USING btree (fecha_limite);

CREATE INDEX idx_cumplimiento_plan ON cumplimiento_plan_mantenimiento USING btree (id_plan_mantenimiento_vehiculo);

CREATE INDEX idx_detalle_gasolinera ON detalle_viaje USING btree (id_gasolinera);

CREATE INDEX idx_detalle_liquidacion_entrega ON detalle_liquidacion USING btree (id_detalle_viaje);

CREATE INDEX idx_detalle_modalidad ON detalle_viaje USING btree (id_modalidad_tarifa);

CREATE INDEX idx_detalle_recepcion_factura ON detalle_recepcion_compra USING btree (id_detalle_factura_proveedor);

CREATE INDEX idx_detalle_tarifa_capacidad ON detalle_viaje USING btree (id_tarifa_capacidad);

CREATE INDEX idx_detalle_viaje_tarifa ON detalle_viaje USING btree (id_tarifa);

CREATE INDEX idx_detalle_viaje_viaje ON detalle_viaje USING btree (id_viaje);

CREATE INDEX idx_gasolinera_ciudad ON gasolinera USING btree (id_ciudad);

CREATE INDEX idx_pago_proveedor_factura ON pago_proveedor USING btree (id_factura_proveedor);

CREATE INDEX idx_plan_mantenimiento_vehiculo ON plan_mantenimiento_vehiculo USING btree (id_vehiculo);

CREATE INDEX idx_producto_marca ON producto USING btree (id_marca);

CREATE INDEX idx_producto_modelo ON producto USING btree (id_modelo);

CREATE INDEX idx_recepcion_factura ON recepcion_compra USING btree (id_factura_proveedor);

CREATE INDEX idx_rol_permiso_permiso ON rol_permiso USING btree (id_permiso);

CREATE INDEX idx_sesion_expiracion ON sesion USING btree (fecha_expiracion) WHERE (fecha_revocacion IS NULL);

CREATE INDEX idx_sesion_usuario ON sesion USING btree (id_usuario);

CREATE INDEX idx_terminal_ciudad ON terminal USING btree (id_ciudad);

CREATE INDEX idx_tramo_trayecto ON tramo_viaje USING btree (id_trayecto);

CREATE INDEX idx_usuario_historial_usuario ON usuario_historial USING btree (id_usuario, id_historial DESC);

CREATE INDEX idx_usuario_rol ON usuario USING btree (id_rol);

CREATE INDEX idx_vehiculo_marca ON vehiculo USING btree (id_marca);

CREATE INDEX idx_vehiculo_modelo ON vehiculo USING btree (id_modelo);

CREATE INDEX pago_directo_mantenimiento ON pago_mantenimiento_directo USING btree (id_mantenimiento);

CREATE INDEX pago_factura_estado ON pago USING btree (id_factura, estado);

CREATE UNIQUE INDEX uq_banco_nombre ON banco USING btree (lower(regexp_replace(btrim((nombre)::text), '\s+'::text, ' '::text, 'g'::text)));

CREATE UNIQUE INDEX uq_ciudad_provincia_nombre ON ciudad USING btree (id_provincia, lower(btrim((nombre)::text)));

CREATE UNIQUE INDEX uq_marca_ambito_nombre ON marca USING btree (ambito, lower(regexp_replace(btrim((nombre)::text), '\s+'::text, ' '::text, 'g'::text)));

CREATE UNIQUE INDEX uq_modelo_marca_nombre ON modelo USING btree (id_marca, lower(regexp_replace(btrim((nombre)::text), '\s+'::text, ' '::text, 'g'::text)));

CREATE UNIQUE INDEX uq_provincia_nombre ON provincia USING btree (lower(btrim((nombre)::text)));

CREATE INDEX vehiculo_chofer_habitual_idx ON vehiculo USING btree (id_chofer_habitual);


-- ============================================================
-- 17. Triggers (agrupados por tabla)
-- ============================================================

CREATE TRIGGER categoria_proteger_tipo BEFORE UPDATE ON categoria_producto FOR EACH ROW EXECUTE FUNCTION proteger_tipo_categoria();

CREATE TRIGGER chofer_foto_desvincular BEFORE DELETE OR UPDATE OF imagen_url ON chofer FOR EACH ROW EXECUTE FUNCTION desvincular_foto_catalogo();

CREATE TRIGGER chofer_periodo_laboral AFTER UPDATE OF fecha_inicio_trabajo, fecha_fin_trabajo ON chofer FOR EACH ROW EXECUTE FUNCTION recalcular_periodo_laboral();

CREATE TRIGGER combustible_ajuste_capacidad BEFORE INSERT OR UPDATE ON combustible_ajuste FOR EACH ROW EXECUTE FUNCTION validar_nivel_combustible();

CREATE TRIGGER combustible_ajuste_instante_coherente BEFORE INSERT OR UPDATE OF fecha, fecha_hora_exacta ON combustible_ajuste FOR EACH ROW EXECUTE FUNCTION completar_instante_ajuste_combustible();

CREATE TRIGGER combustible_apertura_capacidad BEFORE INSERT OR UPDATE ON combustible_control FOR EACH ROW EXECUTE FUNCTION validar_nivel_combustible();

CREATE TRIGGER abastecimiento_instante_coherente BEFORE INSERT OR UPDATE OF fecha_hora, fecha_hora_exacta ON abastecimiento_combustible FOR EACH ROW EXECUTE FUNCTION completar_instante_abastecimiento();

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_combustible FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante();

CREATE TRIGGER combustible_historial BEFORE INSERT OR DELETE OR UPDATE ON configuracion_combustible FOR EACH ROW EXECUTE FUNCTION proteger_configuracion_costos();

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_peaje_trayecto FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_trayecto');

CREATE TRIGGER peaje_historial BEFORE INSERT OR DELETE OR UPDATE ON configuracion_peaje_trayecto FOR EACH ROW EXECUTE FUNCTION proteger_configuracion_costos();

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_remuneracion FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante();

CREATE TRIGGER configuracion_remuneracion_historial BEFORE DELETE OR UPDATE ON configuracion_remuneracion FOR EACH ROW EXECUTE FUNCTION proteger_configuracion_remuneracion();

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_viatico FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante();

CREATE TRIGGER viatico_historial BEFORE INSERT OR DELETE OR UPDATE ON configuracion_viatico FOR EACH ROW EXECUTE FUNCTION proteger_configuracion_costos();

CREATE TRIGGER resolucion_viaje_costos_guard BEFORE INSERT OR UPDATE ON costo_resolucion FOR EACH ROW EXECUTE FUNCTION proteger_resolucion_viaje_anulado();

CREATE CONSTRAINT TRIGGER costo_resuelto_guard AFTER DELETE OR UPDATE ON costo_viaje DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION proteger_estimacion_resuelta();

CREATE TRIGGER costo_viaje_incurrido_guard BEFORE INSERT OR UPDATE ON costo_viaje FOR EACH ROW EXECUTE FUNCTION proteger_costo_sin_incurrir();

CREATE TRIGGER cumplimiento_calcular BEFORE INSERT OR UPDATE ON cumplimiento_plan_mantenimiento FOR EACH ROW EXECUTE FUNCTION validar_cumplimiento_mantenimiento();

CREATE TRIGGER compra_bloquear_producto BEFORE INSERT OR UPDATE OF id_producto ON detalle_factura_proveedor FOR EACH ROW EXECUTE FUNCTION bloquear_producto_historial();

CREATE TRIGGER detalle_historico_guard BEFORE INSERT OR UPDATE ON detalle_factura_proveedor FOR EACH ROW EXECUTE FUNCTION impedir_detalle_historico();

CREATE TRIGGER detalle_liquidacion_validar BEFORE INSERT OR DELETE OR UPDATE ON detalle_liquidacion FOR EACH ROW EXECUTE FUNCTION validar_detalle_liquidacion();

CREATE TRIGGER mantenimiento_bloquear_producto BEFORE INSERT OR UPDATE OF id_producto ON detalle_mantenimiento FOR EACH ROW EXECUTE FUNCTION bloquear_producto_historial();

CREATE TRIGGER mantenimiento_proteger_material BEFORE UPDATE ON detalle_mantenimiento FOR EACH ROW EXECUTE FUNCTION proteger_material_consumido();

CREATE CONSTRAINT TRIGGER detalle_viaje_validar_tarifa AFTER INSERT OR UPDATE ON detalle_viaje DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW EXECUTE FUNCTION validar_tarifas_viaje_final();

CREATE TRIGGER entrega_preparar_modalidad BEFORE INSERT OR UPDATE ON detalle_viaje FOR EACH ROW EXECUTE FUNCTION preparar_modalidad_entrega();

CREATE CONSTRAINT TRIGGER entrega_validar_recorrido AFTER INSERT OR DELETE OR UPDATE ON detalle_viaje DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validar_recorrido_viaje();

CREATE TRIGGER factura_anulada_liquidaciones AFTER UPDATE OF estado ON factura FOR EACH ROW WHEN (((new.estado)::text = 'ANULADA'::text)) EXECUTE FUNCTION liberar_liquidaciones_factura();

CREATE TRIGGER factura_cliente_guard BEFORE INSERT OR DELETE OR UPDATE ON factura FOR EACH ROW EXECUTE FUNCTION proteger_factura_cliente();

CREATE FUNCTION asignar_vencimiento_factura() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.fecha_vencimiento := COALESCE(NEW.fecha_vencimiento, (NEW.fecha_emision + INTERVAL '1 month')::date);
    RETURN NEW;
END;
$$;

CREATE TRIGGER a00_vencimiento_factura
    BEFORE INSERT OR UPDATE OF fecha_emision, fecha_vencimiento ON factura
    FOR EACH ROW EXECUTE FUNCTION asignar_vencimiento_factura();

CREATE TRIGGER a00_vencimiento_factura
    BEFORE INSERT OR UPDATE OF fecha_emision, fecha_vencimiento ON factura_proveedor
    FOR EACH ROW EXECUTE FUNCTION asignar_vencimiento_factura();

CREATE CONSTRAINT TRIGGER factura_totales_empresa AFTER INSERT ON factura DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validar_totales_factura_empresa();

CREATE TRIGGER factura_liquidacion_guard BEFORE INSERT OR DELETE OR UPDATE ON factura_liquidacion FOR EACH ROW EXECUTE FUNCTION proteger_factura_liquidacion();

CREATE CONSTRAINT TRIGGER factura_liquidaciones_totales AFTER INSERT ON factura_liquidacion DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validar_totales_factura_empresa();

CREATE TRIGGER documento_proveedor_historico_guard BEFORE DELETE OR UPDATE ON factura_proveedor FOR EACH ROW EXECUTE FUNCTION proteger_documento_proveedor_historico();

CREATE TRIGGER factura_resoluciones AFTER UPDATE ON factura_proveedor FOR EACH ROW EXECUTE FUNCTION anular_resoluciones_factura();

CREATE TRIGGER feriado_historial BEFORE INSERT OR DELETE OR UPDATE ON feriado FOR EACH ROW EXECUTE FUNCTION proteger_feriado();

CREATE TRIGGER gasolinera_actualizar_trayectos AFTER UPDATE OF nombre ON gasolinera FOR EACH ROW WHEN (((old.nombre)::text IS DISTINCT FROM (new.nombre)::text)) EXECUTE FUNCTION actualizar_nombres_trayectos();

CREATE TRIGGER gasolinera_empresa_guard BEFORE UPDATE OF id_empresa ON gasolinera FOR EACH ROW EXECUTE FUNCTION proteger_empresa_gasolinera();

CREATE TRIGGER gasolinera_modalidad_inicial AFTER INSERT ON gasolinera FOR EACH ROW EXECUTE FUNCTION iniciar_modalidad_gasolinera();

CREATE TRIGGER liquidacion_proteger BEFORE INSERT OR DELETE OR UPDATE ON liquidacion FOR EACH ROW EXECUTE FUNCTION proteger_liquidacion();

CREATE TRIGGER mantenimiento_factura_guard BEFORE INSERT OR UPDATE ON mantenimiento FOR EACH ROW EXECUTE FUNCTION proteger_factura_mantenimiento();

CREATE TRIGGER mantenimiento_version BEFORE UPDATE ON mantenimiento FOR EACH ROW EXECUTE FUNCTION versionar_mantenimiento();

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON modalidad_tarifa_gasolinera FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_gasolinera');

CREATE TRIGGER modalidad_historial BEFORE DELETE OR UPDATE ON modalidad_tarifa_gasolinera FOR EACH ROW EXECUTE FUNCTION proteger_historial_modalidad();

CREATE TRIGGER movimiento_bloquear_producto BEFORE INSERT OR UPDATE OF id_producto ON movimiento_inventario FOR EACH ROW EXECUTE FUNCTION bloquear_producto_historial();

CREATE TRIGGER movimiento_validar_material BEFORE INSERT OR UPDATE ON movimiento_inventario FOR EACH ROW EXECUTE FUNCTION validar_movimiento_material();

CREATE TRIGGER banco_cobro_insert BEFORE INSERT ON pago FOR EACH ROW EXECUTE FUNCTION asignar_banco_cobro();

CREATE TRIGGER cobro_cliente_guard BEFORE INSERT OR DELETE OR UPDATE ON pago FOR EACH ROW EXECUTE FUNCTION proteger_cobro_cliente();

CREATE TRIGGER pago_directo_guard BEFORE INSERT OR UPDATE ON pago_mantenimiento_directo FOR EACH ROW EXECUTE FUNCTION proteger_pago_directo_mantenimiento();

CREATE TRIGGER pago_forma_historica BEFORE INSERT OR UPDATE ON pago_proveedor FOR EACH ROW EXECUTE FUNCTION validar_pago_forma_historica();

CREATE TRIGGER pago_proveedor_historico_guard BEFORE INSERT OR UPDATE ON pago_proveedor FOR EACH ROW EXECUTE FUNCTION validar_pago_proveedor_historico();

CREATE TRIGGER plan_mantenimiento_validar BEFORE INSERT OR UPDATE ON plan_mantenimiento_vehiculo FOR EACH ROW EXECUTE FUNCTION validar_plan_mantenimiento();

CREATE TRIGGER producto_foto_desvincular BEFORE DELETE OR UPDATE OF imagen_url ON producto FOR EACH ROW EXECUTE FUNCTION desvincular_foto_catalogo();

CREATE TRIGGER producto_marca_modelo BEFORE INSERT OR UPDATE ON producto FOR EACH ROW EXECUTE FUNCTION validar_marca_modelo_referencia();

CREATE TRIGGER producto_validar_condicion BEFORE INSERT OR UPDATE ON producto FOR EACH ROW EXECUTE FUNCTION validar_condicion_llanta();

CREATE TRIGGER producto_validar_reglas BEFORE INSERT OR UPDATE ON producto FOR EACH ROW EXECUTE FUNCTION validar_reglas_producto();

CREATE TRIGGER recepcion_historica_guard BEFORE INSERT OR UPDATE ON recepcion_compra FOR EACH ROW EXECUTE FUNCTION impedir_detalle_historico();

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON tarifa FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_gasolinera', 'id_terminal');

CREATE TRIGGER tarifa_proteger_historial BEFORE UPDATE ON tarifa FOR EACH ROW EXECUTE FUNCTION proteger_historial_tarifa();

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON tarifa_capacidad FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_gasolinera', 'capacidad_galones');

CREATE TRIGGER tarifa_capacidad_historial BEFORE UPDATE ON tarifa_capacidad FOR EACH ROW EXECUTE FUNCTION proteger_historial_tarifa_capacidad();

CREATE TRIGGER terminal_actualizar_trayectos AFTER UPDATE OF nombre ON terminal FOR EACH ROW WHEN (((old.nombre)::text IS DISTINCT FROM (new.nombre)::text)) EXECUTE FUNCTION actualizar_nombres_trayectos();

CREATE TRIGGER tramo_bloquear_viaje BEFORE INSERT OR DELETE OR UPDATE ON tramo_viaje FOR EACH ROW EXECUTE FUNCTION bloquear_recorrido_viaje();

CREATE TRIGGER tramo_copiar_trayecto BEFORE INSERT OR UPDATE ON tramo_viaje FOR EACH ROW EXECUTE FUNCTION copiar_trayecto_viaje();

CREATE CONSTRAINT TRIGGER tramo_reconciliar_km AFTER INSERT OR DELETE OR UPDATE ON tramo_viaje DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reconciliar_cumplimientos_viaje();

CREATE CONSTRAINT TRIGGER tramo_validar_recorrido AFTER INSERT OR DELETE OR UPDATE ON tramo_viaje DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validar_recorrido_viaje();

CREATE TRIGGER trayecto_nombre_automatico BEFORE INSERT OR UPDATE ON trayecto FOR EACH ROW EXECUTE FUNCTION generar_nombre_trayecto();

CREATE TRIGGER trayecto_proteger_historial BEFORE UPDATE ON trayecto FOR EACH ROW EXECUTE FUNCTION proteger_historial_trayecto();

CREATE TRIGGER usuario_foto_desvincular BEFORE DELETE OR UPDATE OF imagen_url ON usuario FOR EACH ROW EXECUTE FUNCTION desvincular_foto_usuario();

CREATE TRIGGER usuario_revocar_sesiones AFTER UPDATE OF activo, password_hash ON usuario FOR EACH ROW EXECUTE FUNCTION revocar_sesiones_usuario();

CREATE TRIGGER vehiculo_chofer_habitual_activo BEFORE INSERT OR UPDATE OF id_chofer_habitual ON vehiculo FOR EACH ROW EXECUTE FUNCTION validar_chofer_habitual();

CREATE TRIGGER vehiculo_combustible_saldo BEFORE UPDATE OF capacidad_combustible ON vehiculo FOR EACH ROW EXECUTE FUNCTION validar_capacidad_combustible_vehiculo();

CREATE TRIGGER vehiculo_foto_desvincular BEFORE DELETE OR UPDATE OF imagen_url ON vehiculo FOR EACH ROW EXECUTE FUNCTION desvincular_foto_catalogo();

CREATE TRIGGER vehiculo_marca_modelo BEFORE INSERT OR UPDATE ON vehiculo FOR EACH ROW EXECUTE FUNCTION validar_marca_modelo_referencia();

CREATE TRIGGER vehiculo_referencia_km BEFORE INSERT OR UPDATE ON vehiculo FOR EACH ROW EXECUTE FUNCTION validar_referencia_kilometraje();

CREATE TRIGGER a00_viaje_instante_configuracion BEFORE INSERT OR UPDATE OF fecha_inicio, instante_configuracion ON viaje FOR EACH ROW EXECUTE FUNCTION preparar_instante_configuracion_viaje();

CREATE TRIGGER viaje_costos_guard BEFORE INSERT OR UPDATE OF estado, conservar_costos, kilometraje_efectivo ON viaje FOR EACH ROW EXECUTE FUNCTION proteger_costos_anulacion();

CREATE CONSTRAINT TRIGGER viaje_reconciliar_km AFTER INSERT OR DELETE OR UPDATE ON viaje DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reconciliar_cumplimientos_viaje();

CREATE CONSTRAINT TRIGGER viaje_validar_fecha AFTER UPDATE ON viaje DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW EXECUTE FUNCTION validar_tarifas_viaje_final();

CREATE CONSTRAINT TRIGGER viaje_validar_recorrido AFTER INSERT OR UPDATE ON viaje DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validar_recorrido_viaje();


-- ============================================================
-- 18. Claves foráneas
-- ============================================================

ALTER TABLE ONLY abastecimiento_combustible
    ADD CONSTRAINT abastecimiento_combustible_id_proveedor_fkey FOREIGN KEY (id_proveedor) REFERENCES proveedor(id_proveedor);

ALTER TABLE ONLY abastecimiento_combustible
    ADD CONSTRAINT abastecimiento_combustible_id_vehiculo_fkey FOREIGN KEY (id_vehiculo) REFERENCES vehiculo(id_vehiculo);

ALTER TABLE ONLY abastecimiento_factura
    ADD CONSTRAINT abastecimiento_factura_id_abastecimiento_combustible_fkey FOREIGN KEY (id_abastecimiento_combustible) REFERENCES abastecimiento_combustible(id_abastecimiento_combustible);

ALTER TABLE ONLY abastecimiento_factura
    ADD CONSTRAINT abastecimiento_factura_id_factura_proveedor_fkey FOREIGN KEY (id_factura_proveedor) REFERENCES factura_proveedor(id_factura_proveedor);

ALTER TABLE ONLY catalogo_foto
    ADD CONSTRAINT catalogo_foto_id_chofer_fkey FOREIGN KEY (id_chofer) REFERENCES chofer(id_chofer) ON DELETE CASCADE;

ALTER TABLE ONLY catalogo_foto
    ADD CONSTRAINT catalogo_foto_id_producto_fkey FOREIGN KEY (id_producto) REFERENCES producto(id_producto) ON DELETE CASCADE;

ALTER TABLE ONLY catalogo_foto
    ADD CONSTRAINT catalogo_foto_id_vehiculo_fkey FOREIGN KEY (id_vehiculo) REFERENCES vehiculo(id_vehiculo) ON DELETE CASCADE;

ALTER TABLE ONLY ciudad
    ADD CONSTRAINT ciudad_id_provincia_fkey FOREIGN KEY (id_provincia) REFERENCES provincia(id_provincia) ON DELETE RESTRICT;

ALTER TABLE ONLY combustible_ajuste
    ADD CONSTRAINT combustible_ajuste_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY combustible_ajuste
    ADD CONSTRAINT combustible_ajuste_id_vehiculo_fkey FOREIGN KEY (id_vehiculo) REFERENCES combustible_control(id_vehiculo);

ALTER TABLE ONLY combustible_control
    ADD CONSTRAINT combustible_control_id_vehiculo_fkey FOREIGN KEY (id_vehiculo) REFERENCES vehiculo(id_vehiculo);

ALTER TABLE ONLY combustible_desembolso_historico
    ADD CONSTRAINT combustible_desembolso_historico_id_proveedor_fkey FOREIGN KEY (id_proveedor) REFERENCES proveedor(id_proveedor);

ALTER TABLE ONLY combustible_desembolso_historico
    ADD CONSTRAINT combustible_desembolso_historico_id_vehiculo_fkey FOREIGN KEY (id_vehiculo) REFERENCES vehiculo(id_vehiculo);

ALTER TABLE ONLY configuracion_peaje_trayecto
    ADD CONSTRAINT configuracion_peaje_trayecto_id_trayecto_fkey FOREIGN KEY (id_trayecto) REFERENCES trayecto(id_trayecto);

ALTER TABLE ONLY costo_resolucion
    ADD CONSTRAINT costo_resolucion_id_factura_proveedor_fkey FOREIGN KEY (id_factura_proveedor) REFERENCES factura_proveedor(id_factura_proveedor);

ALTER TABLE ONLY costo_resolucion
    ADD CONSTRAINT costo_resolucion_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY costo_resolucion
    ADD CONSTRAINT costo_resolucion_id_usuario_reapertura_fkey FOREIGN KEY (id_usuario_reapertura) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY costo_resolucion
    ADD CONSTRAINT costo_resolucion_id_viaje_fkey FOREIGN KEY (id_viaje) REFERENCES viaje(id_viaje);

ALTER TABLE ONLY costo_resolucion
    ADD CONSTRAINT costo_resolucion_id_viatico_chofer_fkey FOREIGN KEY (id_viatico_chofer) REFERENCES viatico_chofer(id_viatico_chofer);

ALTER TABLE ONLY costo_resolucion_legado
    ADD CONSTRAINT costo_resolucion_legado_id_proveedor_fkey FOREIGN KEY (id_proveedor) REFERENCES proveedor(id_proveedor);

ALTER TABLE ONLY costo_resolucion_legado
    ADD CONSTRAINT costo_resolucion_legado_id_resolucion_fkey FOREIGN KEY (id_resolucion) REFERENCES costo_resolucion(id_resolucion);

ALTER TABLE ONLY costo_resolucion_legado
    ADD CONSTRAINT costo_resolucion_legado_id_vehiculo_fkey FOREIGN KEY (id_vehiculo) REFERENCES vehiculo(id_vehiculo);

ALTER TABLE ONLY costo_viaje
    ADD CONSTRAINT costo_viaje_id_configuracion_combustible_fkey FOREIGN KEY (id_configuracion_combustible) REFERENCES configuracion_combustible(id_configuracion_combustible);

ALTER TABLE ONLY costo_viaje
    ADD CONSTRAINT costo_viaje_id_remuneracion_chofer_fkey FOREIGN KEY (id_remuneracion_chofer) REFERENCES remuneracion_chofer(id_remuneracion_chofer);

ALTER TABLE ONLY costo_viaje
    ADD CONSTRAINT costo_viaje_id_viatico_chofer_fkey FOREIGN KEY (id_viatico_chofer) REFERENCES viatico_chofer(id_viatico_chofer);

ALTER TABLE ONLY cumplimiento_plan_mantenimiento
    ADD CONSTRAINT cumplimiento_plan_mantenimien_id_plan_mantenimiento_vehicu_fkey FOREIGN KEY (id_plan_mantenimiento_vehiculo) REFERENCES plan_mantenimiento_vehiculo(id_plan_mantenimiento_vehiculo);

ALTER TABLE ONLY cumplimiento_plan_mantenimiento
    ADD CONSTRAINT cumplimiento_plan_mantenimiento_id_mantenimiento_fkey FOREIGN KEY (id_mantenimiento) REFERENCES mantenimiento(id_mantenimiento);

ALTER TABLE ONLY detalle_liquidacion
    ADD CONSTRAINT detalle_liquidacion_id_detalle_viaje_fkey FOREIGN KEY (id_detalle_viaje) REFERENCES detalle_viaje(id_detalle_viaje);

ALTER TABLE ONLY detalle_liquidacion
    ADD CONSTRAINT detalle_liquidacion_id_liquidacion_fkey FOREIGN KEY (id_liquidacion) REFERENCES liquidacion(id_liquidacion);

ALTER TABLE ONLY detalle_viaje
    ADD CONSTRAINT detalle_viaje_id_gasolinera_fkey FOREIGN KEY (id_gasolinera) REFERENCES gasolinera(id_gasolinera);

ALTER TABLE ONLY detalle_viaje
    ADD CONSTRAINT detalle_viaje_id_modalidad_tarifa_fkey FOREIGN KEY (id_modalidad_tarifa) REFERENCES modalidad_tarifa_gasolinera(id_modalidad_tarifa);

ALTER TABLE ONLY detalle_viaje
    ADD CONSTRAINT detalle_viaje_id_tarifa_capacidad_fkey FOREIGN KEY (id_tarifa_capacidad) REFERENCES tarifa_capacidad(id_tarifa_capacidad);

ALTER TABLE ONLY detalle_viaje
    ADD CONSTRAINT detalle_viaje_id_terminal_fkey FOREIGN KEY (id_terminal) REFERENCES terminal(id_terminal);

ALTER TABLE ONLY factura
    ADD CONSTRAINT factura_id_empresa_fkey FOREIGN KEY (id_empresa) REFERENCES empresa(id_empresa);

ALTER TABLE ONLY factura
    ADD CONSTRAINT factura_id_usuario_anulacion_fkey FOREIGN KEY (id_usuario_anulacion) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY factura
    ADD CONSTRAINT factura_id_usuario_creacion_fkey FOREIGN KEY (id_usuario_creacion) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY factura
    ADD CONSTRAINT factura_usuario_ajuste_cierre_fkey FOREIGN KEY (usuario_ajuste_cierre) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY factura_liquidacion
    ADD CONSTRAINT factura_liquidacion_id_factura_fkey FOREIGN KEY (id_factura) REFERENCES factura(id_factura);

ALTER TABLE ONLY factura_liquidacion
    ADD CONSTRAINT factura_liquidacion_id_liquidacion_fkey FOREIGN KEY (id_liquidacion) REFERENCES liquidacion(id_liquidacion);

ALTER TABLE ONLY costo_viaje
    ADD CONSTRAINT fk_costo_viaje FOREIGN KEY (id_viaje) REFERENCES viaje(id_viaje);

ALTER TABLE ONLY detalle_factura_proveedor
    ADD CONSTRAINT fk_detalle_factura_proveedor_factura FOREIGN KEY (id_factura_proveedor) REFERENCES factura_proveedor(id_factura_proveedor);

ALTER TABLE ONLY detalle_factura_proveedor
    ADD CONSTRAINT fk_detalle_factura_proveedor_producto FOREIGN KEY (id_producto) REFERENCES producto(id_producto);

ALTER TABLE ONLY detalle_mantenimiento
    ADD CONSTRAINT fk_detalle_mantenimiento_mantenimiento FOREIGN KEY (id_mantenimiento) REFERENCES mantenimiento(id_mantenimiento);

ALTER TABLE ONLY detalle_mantenimiento
    ADD CONSTRAINT fk_detalle_mantenimiento_producto FOREIGN KEY (id_producto) REFERENCES producto(id_producto);

ALTER TABLE ONLY detalle_recepcion_compra
    ADD CONSTRAINT fk_detalle_recepcion_cabecera FOREIGN KEY (id_recepcion_compra) REFERENCES recepcion_compra(id_recepcion_compra);

ALTER TABLE ONLY detalle_recepcion_compra
    ADD CONSTRAINT fk_detalle_recepcion_factura FOREIGN KEY (id_detalle_factura_proveedor) REFERENCES detalle_factura_proveedor(id_detalle_factura_proveedor);

ALTER TABLE ONLY detalle_viaje
    ADD CONSTRAINT fk_detalle_viaje_producto FOREIGN KEY (id_producto_transportado) REFERENCES producto_transportado(id_producto_transportado);

ALTER TABLE ONLY detalle_viaje
    ADD CONSTRAINT fk_detalle_viaje_tarifa FOREIGN KEY (id_tarifa) REFERENCES tarifa(id_tarifa);

ALTER TABLE ONLY detalle_viaje
    ADD CONSTRAINT fk_detalle_viaje_viaje FOREIGN KEY (id_viaje) REFERENCES viaje(id_viaje);

ALTER TABLE ONLY factura_proveedor
    ADD CONSTRAINT fk_factura_proveedor_proveedor FOREIGN KEY (id_proveedor) REFERENCES proveedor(id_proveedor);

ALTER TABLE ONLY gasto
    ADD CONSTRAINT fk_gasto_proveedor FOREIGN KEY (id_proveedor) REFERENCES proveedor(id_proveedor);

ALTER TABLE ONLY gasto
    ADD CONSTRAINT fk_gasto_vehiculo FOREIGN KEY (id_vehiculo) REFERENCES vehiculo(id_vehiculo);

ALTER TABLE ONLY liquidacion
    ADD CONSTRAINT fk_liquidacion_gasolinera FOREIGN KEY (id_gasolinera) REFERENCES gasolinera(id_gasolinera);

ALTER TABLE ONLY mantenimiento
    ADD CONSTRAINT fk_mantenimiento_proveedor FOREIGN KEY (id_proveedor) REFERENCES proveedor(id_proveedor);

ALTER TABLE ONLY mantenimiento
    ADD CONSTRAINT fk_mantenimiento_vehiculo FOREIGN KEY (id_vehiculo) REFERENCES vehiculo(id_vehiculo);

ALTER TABLE ONLY movimiento_inventario
    ADD CONSTRAINT fk_movimiento_mantenimiento FOREIGN KEY (id_detalle_mantenimiento) REFERENCES detalle_mantenimiento(id_detalle_mantenimiento);

ALTER TABLE ONLY movimiento_inventario
    ADD CONSTRAINT fk_movimiento_producto FOREIGN KEY (id_producto) REFERENCES producto(id_producto);

ALTER TABLE ONLY movimiento_inventario
    ADD CONSTRAINT fk_movimiento_recepcion FOREIGN KEY (id_detalle_recepcion_compra) REFERENCES detalle_recepcion_compra(id_detalle_recepcion_compra);

ALTER TABLE ONLY movimiento_inventario
    ADD CONSTRAINT fk_movimiento_revertido FOREIGN KEY (id_movimiento_revertido) REFERENCES movimiento_inventario(id_movimiento);

ALTER TABLE ONLY pago
    ADD CONSTRAINT fk_pago_factura FOREIGN KEY (id_factura) REFERENCES factura(id_factura);

ALTER TABLE ONLY pago_proveedor
    ADD CONSTRAINT fk_pago_proveedor_factura FOREIGN KEY (id_factura_proveedor) REFERENCES factura_proveedor(id_factura_proveedor);

ALTER TABLE ONLY producto
    ADD CONSTRAINT fk_producto_categoria FOREIGN KEY (id_categoria) REFERENCES categoria_producto(id_categoria);

ALTER TABLE ONLY recepcion_compra
    ADD CONSTRAINT fk_recepcion_factura_proveedor FOREIGN KEY (id_factura_proveedor) REFERENCES factura_proveedor(id_factura_proveedor);

ALTER TABLE ONLY tarifa
    ADD CONSTRAINT fk_tarifa_gasolinera FOREIGN KEY (id_gasolinera) REFERENCES gasolinera(id_gasolinera);

ALTER TABLE ONLY tarifa
    ADD CONSTRAINT fk_tarifa_terminal FOREIGN KEY (id_terminal) REFERENCES terminal(id_terminal);

ALTER TABLE ONLY viaje
    ADD CONSTRAINT fk_viaje_chofer FOREIGN KEY (id_chofer) REFERENCES chofer(id_chofer);

ALTER TABLE ONLY viaje
    ADD CONSTRAINT fk_viaje_vehiculo FOREIGN KEY (id_vehiculo) REFERENCES vehiculo(id_vehiculo);

ALTER TABLE ONLY gasolinera
    ADD CONSTRAINT gasolinera_id_ciudad_fkey FOREIGN KEY (id_ciudad) REFERENCES ciudad(id_ciudad) ON DELETE RESTRICT;

ALTER TABLE ONLY gasolinera
    ADD CONSTRAINT gasolinera_id_empresa_fkey FOREIGN KEY (id_empresa) REFERENCES empresa(id_empresa);

ALTER TABLE ONLY liquidacion_estado_historial
    ADD CONSTRAINT liquidacion_estado_historial_id_liquidacion_fkey FOREIGN KEY (id_liquidacion) REFERENCES liquidacion(id_liquidacion) ON DELETE CASCADE;

ALTER TABLE ONLY liquidacion_estado_historial
    ADD CONSTRAINT liquidacion_estado_historial_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY mantenimiento_historial
    ADD CONSTRAINT mantenimiento_historial_id_actor_fkey FOREIGN KEY (id_actor) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY mantenimiento_historial
    ADD CONSTRAINT mantenimiento_historial_id_mantenimiento_fkey FOREIGN KEY (id_mantenimiento) REFERENCES mantenimiento(id_mantenimiento);

ALTER TABLE ONLY mantenimiento
    ADD CONSTRAINT mantenimiento_id_factura_proveedor_fkey FOREIGN KEY (id_factura_proveedor) REFERENCES factura_proveedor(id_factura_proveedor);

ALTER TABLE ONLY modalidad_tarifa_gasolinera
    ADD CONSTRAINT modalidad_tarifa_gasolinera_id_gasolinera_fkey FOREIGN KEY (id_gasolinera) REFERENCES gasolinera(id_gasolinera) ON DELETE CASCADE;

ALTER TABLE ONLY modelo
    ADD CONSTRAINT modelo_id_marca_fkey FOREIGN KEY (id_marca) REFERENCES marca(id_marca) ON DELETE RESTRICT;

ALTER TABLE ONLY pago
    ADD CONSTRAINT pago_id_banco_fkey FOREIGN KEY (id_banco) REFERENCES banco(id_banco);

ALTER TABLE ONLY pago
    ADD CONSTRAINT pago_id_usuario_anulacion_fkey FOREIGN KEY (id_usuario_anulacion) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY pago
    ADD CONSTRAINT pago_id_usuario_creacion_fkey FOREIGN KEY (id_usuario_creacion) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY pago_mantenimiento_directo
    ADD CONSTRAINT pago_mantenimiento_directo_id_mantenimiento_fkey FOREIGN KEY (id_mantenimiento) REFERENCES mantenimiento(id_mantenimiento);

ALTER TABLE ONLY plan_mantenimiento_vehiculo
    ADD CONSTRAINT plan_mantenimiento_vehiculo_id_vehiculo_fkey FOREIGN KEY (id_vehiculo) REFERENCES vehiculo(id_vehiculo);

ALTER TABLE ONLY producto
    ADD CONSTRAINT producto_id_marca_fkey FOREIGN KEY (id_marca) REFERENCES marca(id_marca) ON DELETE RESTRICT;

ALTER TABLE ONLY producto
    ADD CONSTRAINT producto_id_modelo_fkey FOREIGN KEY (id_modelo) REFERENCES modelo(id_modelo) ON DELETE RESTRICT;

ALTER TABLE ONLY producto
    ADD CONSTRAINT producto_modelo_marca_fk FOREIGN KEY (id_modelo, id_marca) REFERENCES modelo(id_modelo, id_marca) ON DELETE RESTRICT;

ALTER TABLE ONLY remuneracion_chofer
    ADD CONSTRAINT remuneracion_chofer_id_chofer_fkey FOREIGN KEY (id_chofer) REFERENCES chofer(id_chofer);

ALTER TABLE ONLY remuneracion_chofer
    ADD CONSTRAINT remuneracion_chofer_id_configuracion_remuneracion_fkey FOREIGN KEY (id_configuracion_remuneracion) REFERENCES configuracion_remuneracion(id_configuracion_remuneracion);

ALTER TABLE ONLY remuneracion_chofer
    ADD CONSTRAINT remuneracion_chofer_id_feriado_fkey FOREIGN KEY (id_feriado) REFERENCES feriado(id_feriado);

ALTER TABLE ONLY rol_permiso
    ADD CONSTRAINT rol_permiso_id_permiso_fkey FOREIGN KEY (id_permiso) REFERENCES permiso(id_permiso);

ALTER TABLE ONLY rol_permiso
    ADD CONSTRAINT rol_permiso_id_rol_fkey FOREIGN KEY (id_rol) REFERENCES rol(id_rol);

ALTER TABLE ONLY sesion
    ADD CONSTRAINT sesion_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY tarifa_capacidad
    ADD CONSTRAINT tarifa_capacidad_id_gasolinera_fkey FOREIGN KEY (id_gasolinera) REFERENCES gasolinera(id_gasolinera);

ALTER TABLE ONLY terminal
    ADD CONSTRAINT terminal_id_ciudad_fkey FOREIGN KEY (id_ciudad) REFERENCES ciudad(id_ciudad) ON DELETE RESTRICT;

ALTER TABLE ONLY tramo_viaje
    ADD CONSTRAINT tramo_viaje_id_configuracion_peaje_trayecto_id_trayecto_fkey FOREIGN KEY (id_configuracion_peaje_trayecto, id_trayecto) REFERENCES configuracion_peaje_trayecto(id_configuracion_peaje_trayecto, id_trayecto);

ALTER TABLE ONLY tramo_viaje
    ADD CONSTRAINT tramo_viaje_id_trayecto_fkey FOREIGN KEY (id_trayecto) REFERENCES trayecto(id_trayecto);

ALTER TABLE ONLY tramo_viaje
    ADD CONSTRAINT tramo_viaje_id_viaje_fkey FOREIGN KEY (id_viaje) REFERENCES viaje(id_viaje);

ALTER TABLE ONLY trayecto
    ADD CONSTRAINT trayecto_id_gasolinera_destino_fkey FOREIGN KEY (id_gasolinera_destino) REFERENCES gasolinera(id_gasolinera);

ALTER TABLE ONLY trayecto
    ADD CONSTRAINT trayecto_id_gasolinera_origen_fkey FOREIGN KEY (id_gasolinera_origen) REFERENCES gasolinera(id_gasolinera);

ALTER TABLE ONLY trayecto
    ADD CONSTRAINT trayecto_id_terminal_destino_fkey FOREIGN KEY (id_terminal_destino) REFERENCES terminal(id_terminal);

ALTER TABLE ONLY trayecto
    ADD CONSTRAINT trayecto_id_terminal_origen_fkey FOREIGN KEY (id_terminal_origen) REFERENCES terminal(id_terminal);

ALTER TABLE ONLY usuario_foto
    ADD CONSTRAINT usuario_foto_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE CASCADE;

ALTER TABLE ONLY usuario_historial
    ADD CONSTRAINT usuario_historial_id_actor_fkey FOREIGN KEY (id_actor) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY usuario_historial
    ADD CONSTRAINT usuario_historial_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY usuario
    ADD CONSTRAINT usuario_id_rol_fkey FOREIGN KEY (id_rol) REFERENCES rol(id_rol);

ALTER TABLE ONLY vehiculo
    ADD CONSTRAINT vehiculo_chofer_habitual_fk FOREIGN KEY (id_chofer_habitual) REFERENCES chofer(id_chofer) ON DELETE RESTRICT;

ALTER TABLE ONLY vehiculo
    ADD CONSTRAINT vehiculo_id_marca_fkey FOREIGN KEY (id_marca) REFERENCES marca(id_marca) ON DELETE RESTRICT;

ALTER TABLE ONLY vehiculo
    ADD CONSTRAINT vehiculo_id_modelo_fkey FOREIGN KEY (id_modelo) REFERENCES modelo(id_modelo) ON DELETE RESTRICT;

ALTER TABLE ONLY vehiculo
    ADD CONSTRAINT vehiculo_modelo_marca_fk FOREIGN KEY (id_modelo, id_marca) REFERENCES modelo(id_modelo, id_marca) ON DELETE RESTRICT;

ALTER TABLE ONLY viaje_historial
    ADD CONSTRAINT viaje_historial_id_actor_fkey FOREIGN KEY (id_actor) REFERENCES usuario(id_usuario);

ALTER TABLE ONLY viaje_historial
    ADD CONSTRAINT viaje_historial_id_viaje_fkey FOREIGN KEY (id_viaje) REFERENCES viaje(id_viaje);

ALTER TABLE ONLY viatico_chofer
    ADD CONSTRAINT viatico_chofer_id_chofer_fkey FOREIGN KEY (id_chofer) REFERENCES chofer(id_chofer);

ALTER TABLE ONLY viatico_chofer
    ADD CONSTRAINT viatico_chofer_id_configuracion_viatico_fkey FOREIGN KEY (id_configuracion_viatico) REFERENCES configuracion_viatico(id_configuracion_viatico);

CREATE TABLE politica_viatico_ruta (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    vigente_desde timestamp NOT NULL DEFAULT timezone('America/Guayaquil', clock_timestamp())
);
INSERT INTO politica_viatico_ruta DEFAULT VALUES;

CREATE TABLE configuracion_viatico_trayecto (
    id_configuracion_viatico_trayecto integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_trayecto integer NOT NULL REFERENCES trayecto(id_trayecto) ON DELETE CASCADE,
    importe numeric(12,2) NOT NULL CHECK (importe >= 0),
    vigente_desde timestamp NOT NULL,
    vigente_hasta timestamp,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    EXCLUDE USING gist (id_trayecto WITH =, tsrange(vigente_desde, vigente_hasta, '[)') WITH &&)
);
CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_viatico_trayecto
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_trayecto');

ALTER TABLE viatico_chofer
    ALTER COLUMN id_configuracion_viatico DROP NOT NULL,
    ALTER COLUMN importe_diario_aplicado DROP NOT NULL,
    DROP CONSTRAINT viatico_chofer_check,
    ADD CONSTRAINT viatico_chofer_check CHECK (
        (id_configuracion_viatico IS NULL AND importe_diario_aplicado IS NULL AND total >= 0)
        OR (id_configuracion_viatico IS NOT NULL AND importe_diario_aplicado IS NOT NULL
            AND (total = 0 OR total = importe_diario_aplicado))
    );
ALTER TABLE costo_viaje ADD COLUMN id_configuracion_viatico_trayecto integer
    REFERENCES configuracion_viatico_trayecto(id_configuracion_viatico_trayecto)
    CHECK (id_configuracion_viatico_trayecto IS NULL OR tipo_costo = 'VIATICO');

CREATE FUNCTION iniciar_viatico_trayecto(p_trayecto integer, p_desde timestamp DEFAULT NULL) RETURNS void
LANGUAGE sql AS $$
    INSERT INTO configuracion_viatico_trayecto (id_trayecto, importe, vigente_desde)
    SELECT id_trayecto, importe, COALESCE(p_desde, p.vigente_desde)
    FROM (
        SELECT t.id_trayecto, CASE
            WHEN upper(g.nombre) IN ('BBHY SILVAN 1', 'BABAHOYO', 'BUCAY')
                OR (upper(o.nombre) IN ('LA TRONCAL', 'PASCUALES')
                    AND regexp_replace(upper(g.nombre), '[[:space:]]+', ' ', 'g') = 'BABA SILVAN 2') THEN 12
            WHEN upper(g.nombre) IN ('1PETRILLO', '2PETRILLO', 'PETRILLO1') THEN 15
            WHEN upper(o.nombre) = 'PASCUALES'
                AND upper(g.nombre) IN ('RIO VERDE', 'RÍO VERDE', 'KM. 48', 'MECHITA', 'ROCIO', 'ROCÍO',
                                       'SAN JACINTO', 'CECILIA', 'CADME CORP') THEN 15
            WHEN upper(o.nombre) = 'LA TRONCAL' AND upper(g.nombre) IN ('BALOSA', 'PASAJE', 'GRANDCENTRAL') THEN 15
        END AS importe
        FROM trayecto t JOIN terminal o ON o.id_terminal = t.id_terminal_origen
        JOIN gasolinera g ON g.id_gasolinera = t.id_gasolinera_destino
        WHERE t.id_trayecto = p_trayecto
    ) candidatos CROSS JOIN politica_viatico_ruta p
    WHERE importe IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM configuracion_viatico_trayecto c WHERE c.id_trayecto = candidatos.id_trayecto
    );
$$;

CREATE FUNCTION iniciar_viatico_trayecto_nuevo() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM iniciar_viatico_trayecto(NEW.id_trayecto, timezone('America/Guayaquil',clock_timestamp()));
    RETURN NEW;
END;
$$;
CREATE TRIGGER trayecto_viatico_inicial AFTER INSERT ON trayecto
    FOR EACH ROW EXECUTE FUNCTION iniciar_viatico_trayecto_nuevo();

CREATE FUNCTION proteger_ambito_viatico_trayecto() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.id_terminal_origen, NEW.id_gasolinera_origen, NEW.id_terminal_destino, NEW.id_gasolinera_destino)
          IS DISTINCT FROM
       (OLD.id_terminal_origen, OLD.id_gasolinera_origen, OLD.id_terminal_destino, OLD.id_gasolinera_destino)
       AND EXISTS (SELECT 1 FROM configuracion_viatico_trayecto WHERE id_trayecto = OLD.id_trayecto) THEN
        RAISE EXCEPTION 'Cree otro trayecto para cambiar el origen o destino del viático'
            USING ERRCODE='23514', CONSTRAINT='trayecto_historial';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trayecto_ambito_viatico BEFORE UPDATE ON trayecto
    FOR EACH ROW EXECUTE FUNCTION proteger_ambito_viatico_trayecto();

SELECT iniciar_viatico_trayecto(id_trayecto) FROM trayecto;

CREATE TABLE tipo_trabajo_mantenimiento (
    id_tipo_trabajo_mantenimiento integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre varchar(100) NOT NULL CHECK (btrim(nombre) <> ''),
    estado boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX tipo_trabajo_mantenimiento_nombre_key
    ON tipo_trabajo_mantenimiento (lower(regexp_replace(btrim(nombre), '[[:space:]]+', ' ', 'g')));

ALTER TABLE mantenimiento ADD COLUMN id_tipo_trabajo_mantenimiento integer
    REFERENCES tipo_trabajo_mantenimiento(id_tipo_trabajo_mantenimiento);
CREATE INDEX mantenimiento_tipo_trabajo_idx ON mantenimiento(id_tipo_trabajo_mantenimiento);

INSERT INTO tipo_trabajo_mantenimiento(nombre)
SELECT DISTINCT ON (lower(nombre)) nombre
FROM (SELECT regexp_replace(btrim(tipo), '[[:space:]]+', ' ', 'g') AS nombre FROM mantenimiento) existentes
WHERE nombre <> ''
ORDER BY lower(nombre), nombre;

CREATE FUNCTION incorporar_tipo_trabajo_heredado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.id_tipo_trabajo_mantenimiento IS NULL AND btrim(NEW.tipo) <> '' THEN
        INSERT INTO tipo_trabajo_mantenimiento(nombre)
        VALUES (regexp_replace(btrim(NEW.tipo), '[[:space:]]+', ' ', 'g'))
        ON CONFLICT DO NOTHING;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER mantenimiento_catalogar_tipo_heredado AFTER INSERT OR UPDATE OF tipo ON mantenimiento
    FOR EACH ROW EXECUTE FUNCTION incorporar_tipo_trabajo_heredado();


CREATE TABLE IF NOT EXISTS factura_liquidacion_historica (
    id_factura integer NOT NULL REFERENCES factura(id_factura),
    id_liquidacion integer NOT NULL REFERENCES liquidacion(id_liquidacion),
    cliente_documento text CHECK (cliente_documento IS NULL OR btrim(cliente_documento) <> ''),
    respaldo text NOT NULL CHECK (btrim(respaldo) <> ''),
    PRIMARY KEY (id_factura, id_liquidacion),
    UNIQUE (id_liquidacion)
);

CREATE OR REPLACE VIEW factura_liquidacion_consulta AS
    SELECT id_factura, id_liquidacion, vigente, false conciliacion_historica, NULL::text cliente_documento
    FROM factura_liquidacion
    UNION ALL
    SELECT h.id_factura, h.id_liquidacion, f.estado='REGISTRADA', true, h.cliente_documento
    FROM factura_liquidacion_historica h JOIN factura f USING(id_factura);

CREATE FUNCTION validar_conciliacion_factura_historica() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE f factura%ROWTYPE; t record;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT * INTO STRICT f FROM factura WHERE id_factura=NEW.id_factura FOR UPDATE;
    IF NOT f.historico OR f.estado <> 'REGISTRADA' THEN
        RAISE EXCEPTION 'La conciliación requiere una factura histórica vigente' USING ERRCODE='23514';
    END IF;
    SELECT bool_and(l.estado='CONFIRMADA' AND g.id_empresa IS NOT DISTINCT FROM f.id_empresa
                AND NOT EXISTS (SELECT 1 FROM factura_liquidacion a WHERE a.id_liquidacion=l.id_liquidacion AND a.vigente)) compatible,
           SUM(l.valor_transporte+l.recargo) subtotal, SUM(l.retencion) retencion, SUM(l.total_liquidacion) neto
    INTO t FROM factura_liquidacion_historica h JOIN liquidacion l USING(id_liquidacion)
    JOIN gasolinera g USING(id_gasolinera) WHERE h.id_factura=f.id_factura;
    IF t.compatible IS DISTINCT FROM true OR (t.subtotal,t.retencion,t.neto) IS DISTINCT FROM (f.subtotal,f.retencion,f.valor_neto) THEN
        RAISE EXCEPTION 'Las liquidaciones históricas deben ser compatibles y cuadrar con los importes de la factura' USING ERRCODE='23514';
    END IF;
    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER conciliacion_factura_historica_guard
AFTER INSERT OR UPDATE ON factura_liquidacion_historica DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validar_conciliacion_factura_historica();


CREATE TABLE IF NOT EXISTS factura_periodo_fuente (
    id_factura integer PRIMARY KEY REFERENCES factura(id_factura),
    mes_servicio date NOT NULL CHECK (EXTRACT(DAY FROM mes_servicio) = 1),
    gasolinera_documento text NOT NULL CHECK (btrim(gasolinera_documento) <> ''),
    respaldo text NOT NULL CHECK (btrim(respaldo) <> ''),
    servicio_sin_viajes boolean NOT NULL DEFAULT false,
    ajuste_transporte_desde date
        CHECK (EXTRACT(DAY FROM ajuste_transporte_desde) = 1 AND ajuste_transporte_desde <= mes_servicio)
);


CREATE TABLE conciliacion_historica_grupo (
    id_grupo text PRIMARY KEY,
    diferencia_neta numeric(14,2) NOT NULL,
    respaldo text NOT NULL CHECK (btrim(respaldo) <> '')
);

CREATE TABLE conciliacion_historica_grupo_factura (
    id_factura integer PRIMARY KEY REFERENCES factura(id_factura),
    id_grupo text NOT NULL REFERENCES conciliacion_historica_grupo(id_grupo)
);

CREATE TABLE conciliacion_historica_grupo_liquidacion (
    id_liquidacion integer PRIMARY KEY REFERENCES liquidacion(id_liquidacion),
    id_grupo text NOT NULL REFERENCES conciliacion_historica_grupo(id_grupo)
);

CREATE OR REPLACE VIEW factura_liquidacion_consulta AS
    SELECT id_factura, id_liquidacion, vigente, false conciliacion_historica, NULL::text cliente_documento,
        NULL::text id_grupo, NULL::numeric diferencia_neta
    FROM factura_liquidacion
    UNION ALL
    SELECT h.id_factura, h.id_liquidacion, f.estado='REGISTRADA', true, h.cliente_documento, NULL, NULL
    FROM factura_liquidacion_historica h JOIN factura f USING(id_factura)
    UNION ALL
    SELECT f.id_factura, gl.id_liquidacion, f.estado='REGISTRADA', true, NULL, gf.id_grupo, cg.diferencia_neta
    FROM conciliacion_historica_grupo_factura gf JOIN factura f USING(id_factura)
    JOIN conciliacion_historica_grupo_liquidacion gl USING(id_grupo)
    JOIN conciliacion_historica_grupo cg USING(id_grupo);

ALTER TABLE factura_proveedor ADD CONSTRAINT factura_proveedor_usuario_ajuste_fkey FOREIGN KEY (usuario_ajuste_cierre) REFERENCES usuario(id_usuario);

-- 079: recuperacion e invitaciones
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS correo_recuperacion_habilitado boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS usuario_recuperacion (
    id_usuario integer PRIMARY KEY REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    codigo_hash bytea NOT NULL CHECK (octet_length(codigo_hash) = 32),
    expira timestamptz NOT NULL,
    intentos integer NOT NULL DEFAULT 0 CHECK (intentos BETWEEN 0 AND 5)
);
CREATE TABLE IF NOT EXISTS usuario_invitacion (
    id_invitacion bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    correo varchar(254) NOT NULL,
    id_rol integer NOT NULL REFERENCES rol(id_rol),
    id_actor integer NOT NULL REFERENCES usuario(id_usuario),
    token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    fecha_creacion timestamptz NOT NULL DEFAULT clock_timestamp(),
    expira timestamptz NOT NULL,
    estado text NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','ACEPTADA','REVOCADA')),
    correo_enviado boolean NOT NULL DEFAULT false,
    id_usuario integer REFERENCES usuario(id_usuario)
);
CREATE INDEX IF NOT EXISTS usuario_invitacion_correo_idx ON usuario_invitacion(lower(correo));
CREATE OR REPLACE FUNCTION invalidar_recuperacion_usuario() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.correo IS DISTINCT FROM OLD.correo OR NEW.password_hash IS DISTINCT FROM OLD.password_hash
        OR NEW.activo IS DISTINCT FROM OLD.activo OR NEW.nombre_usuario IS DISTINCT FROM OLD.nombre_usuario
        OR NEW.id_rol IS DISTINCT FROM OLD.id_rol
        OR NEW.correo_recuperacion_habilitado IS DISTINCT FROM OLD.correo_recuperacion_habilitado THEN
        DELETE FROM usuario_recuperacion WHERE id_usuario = NEW.id_usuario;
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS usuario_invalidar_recuperacion ON usuario;
CREATE TRIGGER usuario_invalidar_recuperacion AFTER UPDATE ON usuario
FOR EACH ROW EXECUTE FUNCTION invalidar_recuperacion_usuario();

-- 085 Préstamos y categorías
CREATE TABLE categoria_compra (
    id_categoria_compra integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo text UNIQUE,
    nombre varchar(100) NOT NULL CHECK (btrim(nombre)<>''),
    estado boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX categoria_compra_nombre ON categoria_compra(lower(btrim(nombre)));
INSERT INTO categoria_compra(codigo,nombre) VALUES
('GENERAL','Compra general'),('COMBUSTIBLE','Combustible'),('SUELDOS','Sueldos'),
('IESS','Aportes al IESS'),('QUIROGRAFARIO','Préstamo quirografario'),
('LUBRICANTES','Lubricantes'),('REPUESTOS','Repuestos'),('SERVICIOS','Servicios'),
('MANTENIMIENTO','Mantenimiento'),('OTROS','Otros');
ALTER TABLE factura_proveedor
    ADD COLUMN id_categoria_compra integer REFERENCES categoria_compra,
    ADD COLUMN descripcion_compra text,
    ADD COLUMN periodo_sueldos date CHECK (extract(day FROM periodo_sueldos)=1);
CREATE TABLE descripcion_factura_historica (
    id_factura_proveedor integer PRIMARY KEY REFERENCES factura_proveedor,
    texto text NOT NULL CHECK (btrim(texto)<>'')
);
DROP TRIGGER IF EXISTS mantenimiento_catalogar_tipo_heredado ON mantenimiento;
UPDATE tipo_trabajo_mantenimiento SET estado=false WHERE upper(trim(nombre)) IN
('ARREGLO','COMPRA','COMPRAS','FLETE','BILLY SILVA','GASOLINA','CAMBIO','REPUESTO','REPARO','REPARACION','REVISION','VULCANIZADORA');
INSERT INTO tipo_trabajo_mantenimiento(nombre) VALUES
('Cambio de aceite'),('Cambio de filtros'),('Reparación de motor'),('Reparación de frenos'),
('Vulcanización'),('Alineación y balanceo'),('Reparación eléctrica'),('Cambio de neumáticos'),('Otros')
ON CONFLICT DO NOTHING;

CREATE TABLE prestamo (
    id_prestamo integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    origen integer UNIQUE REFERENCES movimiento_financiero_historico,
    tipo text NOT NULL CHECK(tipo IN ('RECIBIDO','OTORGADO')),
    persona text NOT NULL CHECK(btrim(persona)<>''),
    fecha date NOT NULL,
    monto numeric(14,2) NOT NULL CHECK(monto>0 AND monto<>'NaN'),
    medio text NOT NULL CHECK(medio IN ('EFECTIVO','TRANSFERENCIA','CHEQUE') OR (origen IS NOT NULL AND medio='SIN CONFIRMAR')),
    numero_cheque text,
    descripcion text,
    CHECK((medio='CHEQUE')=(numero_cheque IS NOT NULL))
);
CREATE TABLE devolucion_prestamo (
    id_devolucion integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_prestamo integer NOT NULL REFERENCES prestamo,
    fecha date NOT NULL,
    monto numeric(14,2) NOT NULL CHECK(monto>0 AND monto<>'NaN'),
    medio text NOT NULL CHECK(medio IN ('EFECTIVO','TRANSFERENCIA','CHEQUE')),
    numero_cheque text,
    descripcion text,
    CHECK((medio='CHEQUE')=(numero_cheque IS NOT NULL))
);
CREATE INDEX devolucion_por_prestamo ON devolucion_prestamo(id_prestamo);
CREATE FUNCTION importar_prestamo_historico() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.concepto IN ('PRESTAMO','PRESTAMO_RECIBIDO') THEN
        INSERT INTO prestamo(origen,tipo,persona,fecha,monto,medio,numero_cheque,descripcion)
        VALUES(NEW.id_movimiento_financiero_historico,CASE WHEN NEW.concepto='PRESTAMO' THEN 'OTORGADO' ELSE 'RECIBIDO' END,
            NEW.beneficiario,NEW.fecha,NEW.monto,CASE WHEN NEW.numero_cheque IS NULL THEN 'SIN CONFIRMAR' ELSE 'CHEQUE' END,
            NEW.numero_cheque,NEW.observacion);
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER importar_prestamos AFTER INSERT ON movimiento_financiero_historico
    FOR EACH ROW EXECUTE FUNCTION importar_prestamo_historico();
INSERT INTO prestamo(origen,tipo,persona,fecha,monto,medio,numero_cheque,descripcion)
SELECT id_movimiento_financiero_historico,CASE WHEN concepto='PRESTAMO' THEN 'OTORGADO' ELSE 'RECIBIDO' END,
    beneficiario,fecha,monto,CASE WHEN numero_cheque IS NULL THEN 'SIN CONFIRMAR' ELSE 'CHEQUE' END,numero_cheque,observacion
FROM movimiento_financiero_historico WHERE concepto IN ('PRESTAMO','PRESTAMO_RECIBIDO');
ALTER TABLE prestamo
    ADD COLUMN fecha_anulacion timestamptz,
    ADD COLUMN motivo_anulacion varchar(150),
    ADD COLUMN anulado_por integer REFERENCES usuario(id_usuario),
    ADD CONSTRAINT prestamo_anulacion_completa CHECK (
        (fecha_anulacion IS NULL AND motivo_anulacion IS NULL AND anulado_por IS NULL)
        OR (fecha_anulacion IS NOT NULL AND NULLIF(btrim(motivo_anulacion),'') IS NOT NULL AND anulado_por IS NOT NULL)
    );
CREATE VIEW flujo_prestamo AS
SELECT id_prestamo,persona,fecha,numero_cheque,tipo='RECIBIDO' entrada,monto,'Préstamo' movimiento FROM prestamo WHERE fecha_anulacion IS NULL
UNION ALL
SELECT p.id_prestamo,p.persona,d.fecha,d.numero_cheque,p.tipo='OTORGADO',d.monto,'Devolución'
FROM devolucion_prestamo d JOIN prestamo p USING(id_prestamo) WHERE p.fecha_anulacion IS NULL;

-- 087 Consumo mensual de Mechita
INSERT INTO categoria_compra(codigo,nombre) VALUES ('CONSUMO_MENSUAL','Consumo mensual')
ON CONFLICT (lower(btrim(nombre))) DO UPDATE SET codigo='CONSUMO_MENSUAL',estado=true
WHERE categoria_compra.codigo IS NULL;

-- El vínculo se guarda aparte para conservar los documentos históricos inmutables.
CREATE TABLE consumo_mechita (
    id_factura_proveedor integer PRIMARY KEY REFERENCES factura_proveedor,
    periodo date NOT NULL CHECK (extract(day FROM periodo)=1),
    vigente boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX consumo_mechita_mes_activo ON consumo_mechita(periodo) WHERE vigente;

CREATE FUNCTION actualizar_consumo_mechita() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='UPDATE' THEN
        UPDATE consumo_mechita SET vigente=NEW.estado='REGISTRADA'
        WHERE id_factura_proveedor=NEW.id_factura_proveedor;
    ELSIF NEW.historico AND NEW.hoja_origen='CHEQUES' AND NEW.archivo_origen='ENERO -2026-new.xlsm' THEN
        INSERT INTO consumo_mechita(id_factura_proveedor,periodo,vigente)
        SELECT NEW.id_factura_proveedor,x.periodo,NEW.estado='REGISTRADA'
        FROM consumo_mechita_origen x JOIN proveedor p ON p.id_proveedor=NEW.id_proveedor
        WHERE upper(btrim(p.nombre))='MECHITA' AND x.numero=NEW.numero_factura AND x.total=NEW.total;
    END IF;
    RETURN NEW;
END $$;
-- CHEQUES, filas 38 y 39. No inferir el período a partir del importe o de la palabra diésel.
CREATE VIEW consumo_mechita_origen(numero,total,periodo) AS VALUES
    ('180936',7108.74,DATE '2025-09-01'), ('180938',6231.97,DATE '2025-11-01');
INSERT INTO consumo_mechita(id_factura_proveedor,periodo,vigente)
SELECT f.id_factura_proveedor,x.periodo,f.estado='REGISTRADA'
FROM factura_proveedor f JOIN proveedor p USING(id_proveedor)
JOIN consumo_mechita_origen x ON f.numero_factura=x.numero AND f.total=x.total
WHERE f.historico AND f.hoja_origen='CHEQUES' AND f.archivo_origen='ENERO -2026-new.xlsm'
    AND upper(btrim(p.nombre))='MECHITA';
CREATE TRIGGER sincronizar_consumo_mechita AFTER INSERT OR UPDATE OF estado ON factura_proveedor
    FOR EACH ROW EXECUTE FUNCTION actualizar_consumo_mechita();

-- El gasto conserva su vehículo. El documento indica si se pagó fuera de Mechita.
CREATE TABLE gasto_documento_origen (
    id_gasto integer PRIMARY KEY REFERENCES gasto,
    id_factura_proveedor integer NOT NULL REFERENCES factura_proveedor,
    pago_directo boolean NOT NULL
);
CREATE INDEX gasto_documento_factura ON gasto_documento_origen(id_factura_proveedor);

-- Cada referencia representa un pago financiado, un préstamo o una diferencia provisional.
CREATE TABLE conciliacion_mechita_origen (
    referencia text PRIMARY KEY,
    id_pago_proveedor integer UNIQUE REFERENCES pago_proveedor,
    id_prestamo integer UNIQUE REFERENCES prestamo,
    id_gasto integer UNIQUE REFERENCES gasto,
    CHECK (num_nonnulls(id_pago_proveedor,id_prestamo,id_gasto)=1)
);

-- Ajustes de conciliación sin movimiento de caja ni modificación de gastos operativos.
CREATE TABLE ajuste_conciliacion_mechita (
    referencia text PRIMARY KEY,
    fecha date NOT NULL,
    importe numeric(14,2) NOT NULL CHECK (importe <> 0 AND importe <> 'NaN'::numeric),
    motivo text NOT NULL CHECK (btrim(motivo) <> '')
);

CREATE TABLE recibo_mechita (
    id_recibo_mechita integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    numero varchar(100) NOT NULL CHECK (btrim(numero) <> ''),
    fecha date NOT NULL,
    id_usuario integer NOT NULL REFERENCES usuario,
    creado timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX recibo_mechita_ticket ON recibo_mechita(fecha, upper(btrim(numero)));

ALTER TABLE costo_resolucion
    ADD COLUMN id_recibo_mechita integer REFERENCES recibo_mechita,
    DROP CONSTRAINT resolucion_importe_documento,
    ADD CONSTRAINT resolucion_importe_documento CHECK (
        (importe_real=0 AND num_nonnulls(id_factura_proveedor,id_recibo_mechita)=0 AND nullif(btrim(motivo),'') IS NOT NULL)
        OR (importe_real>0 AND (num_nonnulls(id_factura_proveedor,id_recibo_mechita)=1
            OR (historico AND id_recibo_mechita IS NULL)))
    );
ALTER TABLE abastecimiento_combustible ADD COLUMN id_recibo_mechita integer UNIQUE REFERENCES recibo_mechita;
ALTER TABLE gasto ADD COLUMN id_recibo_mechita integer UNIQUE REFERENCES recibo_mechita;

-- Los importes proceden del documento operativo, sin crear un segundo gasto.
CREATE VIEW detalle_recibo_mechita AS
WITH lineas AS (
    SELECT r.id_recibo_mechita, coalesce(v.fecha_inicio,c.fecha) fecha_operativa,
        CASE WHEN r.id_viaje IS NULL THEN 'VIATICO' ELSE 'PEAJE' END concepto,
        r.id_resolucion origen, r.importe_real monto
    FROM costo_resolucion r LEFT JOIN viaje v USING(id_viaje)
    LEFT JOIN viatico_chofer c USING(id_viatico_chofer)
    WHERE r.estado='VIGENTE' AND r.id_recibo_mechita IS NOT NULL
    UNION ALL
    SELECT id_recibo_mechita,fecha_hora::date,'COMBUSTIBLE',id_abastecimiento_combustible,monto
    FROM abastecimiento_combustible WHERE estado='REGISTRADO' AND id_recibo_mechita IS NOT NULL
    UNION ALL
    SELECT id_recibo_mechita,fecha,'GASTO',id_gasto,monto FROM gasto
    WHERE estado='REGISTRADO' AND id_recibo_mechita IS NOT NULL
)
SELECT l.*,r.numero,r.fecha,r.id_usuario,cm.id_factura_proveedor
FROM lineas l JOIN recibo_mechita r USING(id_recibo_mechita)
LEFT JOIN consumo_mechita cm ON cm.vigente AND cm.periodo=date_trunc('month',l.fecha_operativa)::date;

CREATE TABLE alta_historica_trayecto (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_trayecto integer NOT NULL REFERENCES trayecto,
    id_usuario integer NOT NULL REFERENCES usuario,
    motivo text NOT NULL CHECK (btrim(motivo)<>''),
    concepto text NOT NULL CHECK (concepto IN ('peaje','viatico')),
    id_configuracion integer NOT NULL,
    importe numeric NOT NULL,
    desde timestamp NOT NULL,
    hasta timestamp,
    creado timestamptz NOT NULL DEFAULT now()
);

-- El usuario de una carga histórica se desconoce. No atribuirla al jefe.
ALTER TABLE recibo_mechita ADD COLUMN historico boolean NOT NULL DEFAULT false,
    ALTER COLUMN id_usuario DROP NOT NULL,
    ADD CHECK (historico OR id_usuario IS NOT NULL);

ALTER TABLE mantenimiento ADD COLUMN id_recibo_mechita integer UNIQUE REFERENCES recibo_mechita,
    ADD CHECK (id_recibo_mechita IS NULL OR (id_factura_proveedor IS NULL AND NOT pago_directo_automatico));

CREATE TABLE recibo_mechita_linea (
    clave text PRIMARY KEY,
    id_recibo_mechita integer NOT NULL REFERENCES recibo_mechita,
    importe_original numeric(14,2) NOT NULL CHECK (importe_original>0)
);

-- El comprobante puede tener otra fecha que la imputación de la remuneración.
CREATE TABLE respaldo_extra_mechita (
    fecha date NOT NULL, chofer text NOT NULL, importe numeric NOT NULL,
    numero text NOT NULL, fecha_ticket date NOT NULL, PRIMARY KEY(fecha,chofer)
);

-- Sólo se documentan coincidencias exactas de fecha operativa, chofer e importe.
INSERT INTO respaldo_extra_mechita VALUES
('2026-01-11','GUERRERO',30,'1648','2026-01-11'),
('2026-01-26','ESPINOZA',170,'1679','2026-01-26'),
('2026-02-21','PEREZ',30,'1727','2026-02-21'),
('2026-02-28','PEREZ',40,'1740','2026-02-28'),
('2026-03-01','GUERRERO',30,'1741','2026-03-01'),
('2026-03-08','PEREZ',25,'1757','2026-03-08'),
('2026-03-14','ESPINOZA',385,'1772','2026-03-14'),
('2026-05-17','GUERRERO',30,'1935','2026-05-17'),
('2026-05-31','GUERRERO',30,'1974','2026-05-31'),
('2026-06-06','AREVALO',60,'2000','2026-06-07'),
('2026-07-12','GUERRERO',30,'2063','2026-07-12'),
('2026-08-17','AREVALO',40,'2122','2026-08-16'),
('2026-08-23','PEREZ',40,'2136','2026-08-23'),
('2026-10-17','PEREZ',55,'2324','2026-10-17'),
('2026-10-30','PEREZ',40,'2378','2026-10-31'),
('2026-11-08','PEREZ',40,'2400','2026-11-08'),
('2026-11-21','PEREZ',40,'2430','2026-11-22'),
('2026-11-30','PEREZ',55,'2451','2026-11-29');

-- Una línea por aplicación, no una copia de su importe en otro gasto.
ALTER TABLE gasto ADD COLUMN pagado_por text NOT NULL DEFAULT 'MECHITA'
    CHECK (pagado_por IN ('MECHITA','CAPECOMSIL')),
    ADD CHECK (pagado_por = 'MECHITA' OR id_recibo_mechita IS NULL);

CREATE VIEW origen_recibo_mechita AS
WITH legado AS (
    SELECT l.*,f.fecha reconocimiento FROM costo_resolucion_legado l
    LEFT JOIN fecha_reconocimiento_costo_legado f USING(origen)
    WHERE l.estado='REGISTRADO'
), costos AS (
    SELECT r.*,coalesce(v.fecha_inicio,vc.fecha) dia,
        CASE WHEN r.id_viaje IS NULL THEN 'VIATICO' ELSE 'PEAJE' END tipo
    FROM costo_resolucion r LEFT JOIN viaje v USING(id_viaje)
    LEFT JOIN viatico_chofer vc USING(id_viatico_chofer)
    WHERE r.estado='VIGENTE' AND r.importe_real>0
), lineas AS (
    SELECT 'LEGADO:'||l.id_legado clave,coalesce(l.reconocimiento,r.dia) fecha_operativa,
        r.tipo concepto,r.id_resolucion origen,l.monto,l.numero_comprobante::text ticket,l.fecha fecha_ticket,
        NULL::integer directo
    FROM costos r JOIN legado l USING(id_resolucion)
    UNION ALL
    SELECT 'COSTO:'||r.id_resolucion,r.dia,r.tipo,r.id_resolucion,
        r.importe_real-coalesce(l.aplicado,0),NULL,r.dia,r.id_recibo_mechita
    FROM costos r LEFT JOIN (SELECT id_resolucion,sum(monto) aplicado FROM legado GROUP BY 1) l USING(id_resolucion)
    UNION ALL
    SELECT 'DIESEL:'||id_combustible_historico,fecha,'COMBUSTIBLE',id_combustible_historico,
        monto,numero_comprobante,fecha,NULL FROM combustible_desembolso_historico WHERE estado='REGISTRADO'
    UNION ALL
    SELECT 'CARGA:'||id_abastecimiento_combustible,fecha_hora::date,'COMBUSTIBLE',
        id_abastecimiento_combustible,monto,NULL,fecha_hora::date,id_recibo_mechita
    FROM abastecimiento_combustible WHERE estado='REGISTRADO'
    UNION ALL
    SELECT 'GASTO:'||g.id_gasto,g.fecha,'GASTO',g.id_gasto,g.monto,g.numero_comprobante,g.fecha,g.id_recibo_mechita
    FROM gasto g WHERE g.estado='REGISTRADO' AND g.pagado_por='MECHITA'
        AND NOT EXISTS(SELECT FROM gasto_documento_origen d WHERE d.id_gasto=g.id_gasto AND d.pago_directo)
        AND NOT EXISTS(SELECT FROM conciliacion_mechita_origen o WHERE o.id_gasto=g.id_gasto)
    UNION ALL
    SELECT 'EXTRA:'||r.id_remuneracion_chofer,r.fecha,'EXTRA',r.id_remuneracion_chofer,
        r.importe_adicional,e.numero,coalesce(e.fecha_ticket,r.fecha),NULL
    FROM remuneracion_chofer r JOIN chofer c USING(id_chofer)
    LEFT JOIN respaldo_extra_mechita e ON e.fecha=r.fecha AND e.chofer=upper(btrim(c.nombre))
        AND e.importe=r.importe_adicional AND r.adicional_historico=e.importe
    UNION ALL
    SELECT 'ANTICIPO:'||id_movimiento_financiero_historico,fecha,'ANTICIPO',id_movimiento_financiero_historico,
        monto,numero_comprobante,fecha,NULL FROM movimiento_financiero_historico
    WHERE concepto='ANTICIPO_SUELDO' AND numero_cheque IS NULL
    UNION ALL
    SELECT 'TALLER:'||p.clave,m.fecha_inicio,'MANTENIMIENTO',m.id_mantenimiento,p.monto,
        p.numero_comprobante,p.fecha,NULL FROM mantenimiento m JOIN mantenimiento_pago p USING(id_mantenimiento)
    WHERE m.estado='REGISTRADO' AND p.estado='REGISTRADO'
    UNION ALL
    SELECT 'MANT:'||m.id_mantenimiento,m.fecha_inicio,'MANTENIMIENTO',m.id_mantenimiento,
        m.monto-coalesce(p.aplicado,0),NULL,m.fecha_inicio,m.id_recibo_mechita FROM mantenimiento m
    LEFT JOIN (SELECT id_mantenimiento,sum(monto) aplicado FROM mantenimiento_pago WHERE estado='REGISTRADO' GROUP BY 1) p USING(id_mantenimiento)
    WHERE m.estado='REGISTRADO'
    UNION ALL
    SELECT 'FLETE:'||p.id_pago_proveedor,p.fecha_pago,'FLETE',p.id_pago_proveedor,p.monto,
        p.numero_comprobante,p.fecha_pago,NULL FROM pago_proveedor p JOIN conciliacion_mechita_origen o USING(id_pago_proveedor)
    WHERE p.estado='REGISTRADO'
    UNION ALL
    SELECT 'PRESTAMO:'||p.id_prestamo,p.fecha,'PRESTAMO',p.id_prestamo,p.monto,h.numero_comprobante,p.fecha,NULL
    FROM prestamo p JOIN conciliacion_mechita_origen o USING(id_prestamo)
    LEFT JOIN movimiento_financiero_historico h ON h.id_movimiento_financiero_historico=p.origen
    WHERE p.tipo='OTORGADO' AND p.fecha_anulacion IS NULL
)
SELECT clave,fecha_operativa,concepto,origen,monto,nullif(btrim(ticket),'') ticket,fecha_ticket,directo
FROM lineas WHERE monto<>0;

CREATE VIEW estado_recibo_mechita AS
SELECT o.*,r.id_recibo_mechita,r.numero,r.fecha,r.id_usuario,r.historico,
    l.importe_original IS NOT NULL AND l.importe_original<>o.monto importe_modificado
FROM origen_recibo_mechita o LEFT JOIN recibo_mechita_linea l USING(clave)
LEFT JOIN recibo_mechita r ON r.id_recibo_mechita=coalesce(o.directo,l.id_recibo_mechita);

CREATE OR REPLACE VIEW detalle_recibo_mechita AS
SELECT e.id_recibo_mechita,e.fecha_operativa,e.concepto,e.origen,e.monto::numeric(14,2) monto,e.numero,e.fecha,e.id_usuario,
    cm.id_factura_proveedor,e.clave,e.historico,e.importe_modificado
FROM estado_recibo_mechita e LEFT JOIN consumo_mechita cm ON cm.vigente AND cm.periodo=date_trunc('month',e.fecha_operativa)::date
WHERE e.id_recibo_mechita IS NOT NULL;

CREATE TABLE reclasificacion_abastecimiento_mechita (
    id_abastecimiento_combustible integer PRIMARY KEY REFERENCES abastecimiento_combustible,
    id_factura_proveedor integer UNIQUE NOT NULL REFERENCES factura_proveedor,
    id_recibo_mechita integer UNIQUE NOT NULL REFERENCES recibo_mechita,
    creado timestamptz NOT NULL DEFAULT now()
);

-- 095: revisiones de peajes y viaticos de trayecto.

ALTER TABLE configuracion_peaje_trayecto ADD COLUMN reemplazada_en timestamptz;
ALTER TABLE configuracion_viatico_trayecto ADD COLUMN reemplazada_en timestamptz;
ALTER TABLE configuracion_peaje_trayecto DROP CONSTRAINT peaje_vigencia_instante,
    ADD CONSTRAINT peaje_vigencia_instante EXCLUDE USING gist
    (id_trayecto WITH =, tsrange(vigente_desde, vigente_hasta, '[)') WITH &&) WHERE (reemplazada_en IS NULL);
ALTER TABLE configuracion_viatico_trayecto
    DROP CONSTRAINT configuracion_viatico_trayecto_id_trayecto_tsrange_excl,
    ADD CONSTRAINT viatico_trayecto_vigencia_instante EXCLUDE USING gist
    (id_trayecto WITH =, tsrange(vigente_desde, vigente_hasta, '[)') WITH &&) WHERE (reemplazada_en IS NULL);

-- La inserción ordinaria cierra solo la revisión que aplica a registros nuevos.
CREATE FUNCTION gestionar_vigencia_de_trayecto() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE instante timestamp;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP = 'INSERT' AND NEW.fecha_inicio IS NULL AND NEW.vigente_desde IS NULL THEN
        IF NEW.fecha_fin IS NOT NULL OR NEW.vigente_hasta IS NOT NULL THEN
            RAISE EXCEPTION 'Una nueva vigencia automática debe quedar abierta' USING ERRCODE='23514';
        END IF;
        instante := timezone('America/Guayaquil',clock_timestamp());
        EXECUTE format('UPDATE %I.%I SET vigente_hasta=$1 WHERE id_trayecto=$2
            AND reemplazada_en IS NULL AND tsrange(vigente_desde,vigente_hasta,''[)'') @> $1',
            TG_TABLE_SCHEMA,TG_TABLE_NAME) USING instante,NEW.id_trayecto;
        NEW.vigente_desde := instante;
    ELSIF TG_OP = 'INSERT' THEN
        NEW.vigente_desde := COALESCE(NEW.vigente_desde, NEW.fecha_inicio::timestamp);
        NEW.vigente_hasta := COALESCE(NEW.vigente_hasta, (NEW.fecha_fin + 1)::timestamp);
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
END $$;

CREATE OR REPLACE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_peaje_trayecto
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_de_trayecto();
CREATE OR REPLACE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_viatico_trayecto
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_de_trayecto();

ALTER TABLE alta_historica_trayecto ADD COLUMN detalle jsonb;

CREATE TABLE viatico_trayecto_preservado (
    id_viaje integer PRIMARY KEY REFERENCES viaje(id_viaje) ON DELETE CASCADE,
    id_chofer integer NOT NULL REFERENCES chofer(id_chofer),
    fecha date NOT NULL
);

CREATE TABLE revision_vigencia_remuneracion (
    id_revision bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario integer NOT NULL REFERENCES usuario(id_usuario),
    motivo text NOT NULL CHECK (btrim(motivo) <> ''),
    id_configuracion_nueva integer NOT NULL REFERENCES configuracion_remuneracion(id_configuracion_remuneracion),
    detalle jsonb NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT clock_timestamp()
);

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

CREATE TABLE revision_vigencia_operativa (
    id_revision bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    catalogo text NOT NULL CHECK (catalogo IN ('configuracion_combustible', 'tarifa', 'tarifa_capacidad', 'modalidad_tarifa_gasolinera')),
    id_usuario integer NOT NULL REFERENCES usuario(id_usuario),
    motivo text NOT NULL CHECK (btrim(motivo) <> ''),
    detalle jsonb NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT clock_timestamp()
);
