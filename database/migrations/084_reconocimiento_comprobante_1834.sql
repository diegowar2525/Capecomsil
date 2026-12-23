CREATE TABLE IF NOT EXISTS fecha_reconocimiento_costo_legado (
    origen text PRIMARY KEY,
    fecha date NOT NULL
);

-- Referencia estable del lote de abril, disponible también antes de reimportar el libro.
INSERT INTO fecha_reconocimiento_costo_legado (origen, fecha)
VALUES ('2026-04:PEAJE:1834:0', DATE '2026-04-06')
ON CONFLICT (origen) DO NOTHING;

CREATE OR REPLACE VIEW costo_real_operativo AS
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
