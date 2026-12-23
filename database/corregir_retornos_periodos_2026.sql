-- Ejecutar en una sola transacción tras importar los libros de febrero a noviembre.
BEGIN;
SELECT pg_advisory_xact_lock(72631,1);
CREATE TABLE IF NOT EXISTS auditoria_retornos_2026 (
    id_viaje integer PRIMARY KEY, recorrido jsonb NOT NULL, costos jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS auditoria_periodos_2026 (
    id_chofer integer PRIMARY KEY, anterior jsonb NOT NULL, remuneraciones jsonb NOT NULL
);
INSERT INTO auditoria_periodos_2026
SELECT c.id_chofer,to_jsonb(c), (SELECT jsonb_agg(r ORDER BY fecha) FROM remuneracion_chofer r WHERE r.id_chofer=c.id_chofer)
FROM (SELECT id_chofer,fecha_inicio_trabajo,fecha_fin_trabajo FROM chofer WHERE nombre IN ('CASTRO','AGAPITO')) c
ON CONFLICT DO NOTHING;
CREATE TEMP TABLE pendientes_retorno ON COMMIT DROP AS
SELECT v.id_viaje,v.instante_configuracion instante,primero.id_terminal_origen terminal,
       ultimo.id_gasolinera_destino estacion,fin.orden
FROM viaje v
JOIN tramo_viaje inicio ON inicio.id_viaje=v.id_viaje AND inicio.orden=1
JOIN trayecto primero ON primero.id_trayecto=inicio.id_trayecto
JOIN LATERAL (SELECT * FROM tramo_viaje tr WHERE tr.id_viaje=v.id_viaje ORDER BY orden DESC LIMIT 1) fin ON true
JOIN trayecto ultimo ON ultimo.id_trayecto=fin.id_trayecto
WHERE v.estado='REGISTRADO' AND v.fecha_inicio BETWEEN '2026-02-01' AND '2026-11-30'
  AND v.kilometraje_efectivo IS NULL AND ultimo.id_terminal_destino IS NULL
  AND NOT EXISTS(SELECT FROM auditoria_retornos_2026 a WHERE a.id_viaje=v.id_viaje);
INSERT INTO auditoria_retornos_2026
SELECT p.id_viaje,(SELECT jsonb_agg(t ORDER BY orden) FROM tramo_viaje t WHERE t.id_viaje=p.id_viaje),
 COALESCE((SELECT jsonb_agg(c) FROM costo_viaje c WHERE c.id_viaje=p.id_viaje),'[]')
FROM pendientes_retorno p;

-- Si no existe ruta directa en ningún sentido, invertir el último enlace y regresar desde la estación anterior.
CREATE TEMP TABLE etapas_retorno ON COMMIT DROP AS
WITH destinos AS (
 SELECT p.*,a.id_gasolinera_origen anterior,
    NOT EXISTS(SELECT FROM trayecto t WHERE (t.id_terminal_origen=p.terminal AND t.id_gasolinera_destino=p.estacion)
      OR (t.id_terminal_destino=p.terminal AND t.id_gasolinera_origen=p.estacion)) volver_por_anterior
 FROM pendientes_retorno p JOIN tramo_viaje tr USING(id_viaje,orden) JOIN trayecto a USING(id_trayecto)
)
SELECT id_viaje,instante,orden+1 orden,estacion origen,anterior destino,NULL::integer terminal FROM destinos WHERE volver_por_anterior
UNION ALL
SELECT id_viaje,instante,orden+1+volver_por_anterior::int,CASE WHEN volver_por_anterior THEN anterior ELSE estacion END,NULL,terminal FROM destinos;

-- Copiar distancia y vigencias de peaje solo para sentidos ausentes.
CREATE TEMP TABLE inversos ON COMMIT DROP AS
SELECT DISTINCT i.id_trayecto ida,e.origen,e.destino,e.terminal,i.kilometros
FROM etapas_retorno e JOIN trayecto i ON i.id_gasolinera_destino=e.origen
 AND (i.id_terminal_origen=e.terminal OR i.id_gasolinera_origen=e.destino)
WHERE NOT EXISTS (SELECT FROM trayecto t WHERE t.id_gasolinera_origen=e.origen
 AND (t.id_terminal_destino=e.terminal OR t.id_gasolinera_destino=e.destino));
WITH nuevos AS (
 INSERT INTO trayecto(id_gasolinera_origen,id_terminal_destino,id_gasolinera_destino,kilometros,observacion)
 SELECT origen,terminal,destino,kilometros,'Retorno estimado a partir del trayecto inverso de 2026' FROM inversos RETURNING *
)
INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe,fecha_inicio,fecha_fin,vigente_desde,vigente_hasta,observacion)
SELECT n.id_trayecto,p.importe,p.fecha_inicio,p.fecha_fin,p.vigente_desde,p.vigente_hasta,'Estimación según el sentido inverso'
FROM nuevos n JOIN inversos i ON n.id_gasolinera_origen=i.origen AND (n.id_terminal_destino=i.terminal OR n.id_gasolinera_destino=i.destino)
JOIN configuracion_peaje_trayecto p ON p.id_trayecto=i.ida;

INSERT INTO tramo_viaje(id_viaje,id_trayecto,id_configuracion_peaje_trayecto,peaje_aplicado,orden,kilometros,observacion)
SELECT e.id_viaje,t.id_trayecto,p.id_configuracion_peaje_trayecto,p.importe,e.orden,t.kilometros,'Retorno estimado a la terminal de carga'
FROM etapas_retorno e LEFT JOIN trayecto t ON t.id_gasolinera_origen=e.origen
 AND (t.id_terminal_destino=e.terminal OR t.id_gasolinera_destino=e.destino)
LEFT JOIN configuracion_peaje_trayecto p ON p.id_trayecto=t.id_trayecto AND tsrange(p.vigente_desde,p.vigente_hasta,'[)') @> e.instante
ORDER BY e.id_viaje,e.orden;

CREATE TEMP TABLE recorrido_final ON COMMIT DROP AS
SELECT id_viaje,sum(kilometros) km,sum(peaje_aplicado) peajes FROM tramo_viaje JOIN pendientes_retorno USING(id_viaje) GROUP BY id_viaje;
UPDATE costo_viaje c SET kilometros_aplicados=r.km,galones_estimados=round(r.km*c.consumo_galones_km_aplicado,6),
 valor=round(round(r.km*c.consumo_galones_km_aplicado,6)*c.precio_por_galon_aplicado,2)
FROM recorrido_final r WHERE c.id_viaje=r.id_viaje AND c.tipo_costo='COMBUSTIBLE';
UPDATE costo_viaje c SET valor=r.peajes FROM recorrido_final r WHERE c.id_viaje=r.id_viaje AND c.tipo_costo='PEAJE';
-- Viajes registrados sin estimación previa. Usar la configuración histórica correspondiente.
INSERT INTO costo_viaje(id_viaje,tipo_costo,valor,descripcion)
SELECT r.id_viaje,'PEAJE',r.peajes,'Peajes del recorrido' FROM recorrido_final r
WHERE NOT EXISTS(SELECT FROM costo_viaje c WHERE c.id_viaje=r.id_viaje AND c.tipo_costo='PEAJE');
INSERT INTO costo_viaje(id_viaje,tipo_costo,valor,descripcion,kilometros_aplicados,galones_estimados,
 id_configuracion_combustible,consumo_galones_km_aplicado,precio_por_galon_aplicado)
SELECT r.id_viaje,'COMBUSTIBLE',round(round(r.km*f.consumo_galones_km,6)*f.precio_por_galon,2),'Combustible estimado del recorrido',
 r.km,round(r.km*f.consumo_galones_km,6),f.id_configuracion_combustible,f.consumo_galones_km,f.precio_por_galon
FROM recorrido_final r JOIN pendientes_retorno p USING(id_viaje)
JOIN configuracion_combustible f ON tsrange(f.vigente_desde,f.vigente_hasta,'[)') @> p.instante
WHERE NOT EXISTS(SELECT FROM costo_viaje c WHERE c.id_viaje=r.id_viaje AND c.tipo_costo='COMBUSTIBLE');
UPDATE viaje SET version=version+1 WHERE id_viaje IN (SELECT id_viaje FROM pendientes_retorno);

DO $$
DECLARE castro int; agapito int;
BEGIN
 SELECT id_chofer INTO STRICT castro FROM chofer WHERE nombre='CASTRO';
 SELECT id_chofer INTO STRICT agapito FROM chofer WHERE nombre='AGAPITO';
 IF (SELECT array_agg(DISTINCT fecha_inicio::date ORDER BY fecha_inicio::date) FROM viaje WHERE id_chofer=castro AND estado='REGISTRADO')
    IS DISTINCT FROM ARRAY[DATE '2026-01-06'] THEN RAISE EXCEPTION 'Revisar actividad de Castro'; END IF;
 UPDATE chofer SET fecha_inicio_trabajo='2026-01-06',fecha_fin_trabajo='2026-01-06'
 WHERE id_chofer=castro AND fecha_inicio_trabajo='2026-01-01' AND fecha_fin_trabajo IS NULL;
 IF EXISTS(SELECT FROM viaje WHERE id_chofer=agapito AND fecha_inicio='2026-06-22' AND estado='REGISTRADO')
 AND NOT EXISTS(SELECT FROM chofer_periodos_trabajo WHERE id_chofer=agapito AND daterange(fecha_inicio,fecha_fin,'[]') @> DATE '2026-06-22') THEN
    INSERT INTO chofer_periodo_adicional VALUES(agapito,'2026-06-22','2026-06-22');
    PERFORM recalcular_remuneracion(agapito,DATE '2026-06-22');
 END IF;
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
DO $$
BEGIN
 IF EXISTS(SELECT FROM recorrido_final r LEFT JOIN costo_viaje c ON c.id_viaje=r.id_viaje AND c.tipo_costo='COMBUSTIBLE'
    LEFT JOIN costo_viaje p ON p.id_viaje=r.id_viaje AND p.tipo_costo='PEAJE'
    WHERE c.kilometros_aplicados IS DISTINCT FROM r.km OR p.valor IS DISTINCT FROM r.peajes)
 THEN RAISE EXCEPTION 'Recorrido y estimaciones inconsistentes'; END IF;
 IF EXISTS(SELECT FROM pendientes_retorno p JOIN LATERAL
    (SELECT t.id_terminal_destino terminal FROM tramo_viaje tr JOIN trayecto t USING(id_trayecto)
     WHERE tr.id_viaje=p.id_viaje ORDER BY orden DESC LIMIT 1) fin ON true
    WHERE p.terminal IS NULL OR p.terminal IS DISTINCT FROM fin.terminal)
 THEN RAISE EXCEPTION 'Retorno incompleto'; END IF;
END $$;
COMMIT;
