-- Existencias físicas estimadas; no generan gastos ni facturas.
CREATE TABLE combustible_control (
 id_vehiculo integer PRIMARY KEY REFERENCES vehiculo(id_vehiculo),
 capacidad_galones numeric(12,4) NOT NULL CHECK(capacidad_galones>0),
 fecha_inicio date NOT NULL,
 saldo_inicial numeric(12,4) NOT NULL CHECK(saldo_inicial>=0 AND saldo_inicial<=capacidad_galones)
);
CREATE TABLE combustible_ajuste (
 id_ajuste integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_vehiculo integer NOT NULL REFERENCES combustible_control(id_vehiculo),
 fecha date NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date,
 registrado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
 saldo_anterior numeric(18,6) NOT NULL,
 nivel_real numeric(12,4) NOT NULL CHECK(nivel_real>=0),
 diferencia numeric(18,6) GENERATED ALWAYS AS (nivel_real-saldo_anterior) STORED,
 motivo text NOT NULL CHECK(length(trim(motivo))>0),
 id_usuario integer REFERENCES usuario(id_usuario)
);
CREATE INDEX combustible_ajuste_vehiculo ON combustible_ajuste(id_vehiculo,fecha);
CREATE VIEW combustible_movimiento AS
 SELECT c.id_vehiculo,c.fecha_inicio fecha,'APERTURA'::text tipo,c.id_vehiculo referencia,
 c.saldo_inicial::numeric galones,'Saldo inicial'::text descripcion FROM combustible_control c
 UNION ALL
 SELECT a.id_vehiculo,a.fecha_hora::date,'ABASTECIMIENTO',a.id_abastecimiento_combustible,
 a.galones,'Factura '||COALESCE(g.numero_comprobante,'—')
 FROM abastecimiento_combustible a JOIN gasto g USING(id_gasto)
 JOIN combustible_control c ON c.id_vehiculo=a.id_vehiculo
 WHERE g.estado='REGISTRADO' AND a.fecha_hora::date>=c.fecha_inicio
 UNION ALL
 SELECT v.id_vehiculo,v.fecha_inicio::date,'CONSUMO ESTIMADO',v.id_viaje,-cv.galones_estimados,'Viaje '||v.id_viaje
 FROM viaje v JOIN costo_viaje cv USING(id_viaje) JOIN combustible_control c ON c.id_vehiculo=v.id_vehiculo
 WHERE v.estado='REGISTRADO' AND cv.tipo_costo='COMBUSTIBLE' AND v.fecha_inicio::date>=c.fecha_inicio
 UNION ALL
 SELECT a.id_vehiculo,a.fecha,'AJUSTE',a.id_ajuste,a.diferencia,a.motivo FROM combustible_ajuste a;
