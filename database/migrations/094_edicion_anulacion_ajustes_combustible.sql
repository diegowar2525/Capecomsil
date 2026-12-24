BEGIN;
ALTER TABLE combustible_ajuste
 ADD COLUMN IF NOT EXISTS modificado_en timestamptz,
 ADD COLUMN IF NOT EXISTS modificado_por integer,
 ADD COLUMN IF NOT EXISTS anulado_en timestamptz,
 ADD COLUMN IF NOT EXISTS anulado_por integer;
CREATE TABLE IF NOT EXISTS combustible_ajuste_auditoria (
 id_auditoria bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_ajuste integer NOT NULL REFERENCES combustible_ajuste(id_ajuste),
 id_vehiculo integer NOT NULL REFERENCES vehiculo(id_vehiculo),
 accion text NOT NULL CHECK (accion IN ('EDITAR','ANULAR')),
 fecha_anterior date NOT NULL, nivel_anterior numeric(12,4) NOT NULL,
 motivo_anterior text NOT NULL, fecha_nueva date, nivel_nuevo numeric(12,4),
 motivo_nuevo text, registrado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
 id_usuario integer REFERENCES usuario(id_usuario)
);
CREATE OR REPLACE VIEW combustible_movimiento AS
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


COMMIT;
