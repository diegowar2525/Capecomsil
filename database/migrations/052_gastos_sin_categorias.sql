-- Gastos adicionales sin catálogo; peajes identificados directamente por su origen.
DROP VIEW gasto_clasificado;
ALTER TABLE gasto DROP CONSTRAINT gasto_tipo_operativo, DROP CONSTRAINT gasto_origen;
UPDATE gasto g SET origen='PEAJE' FROM tipo_gasto t
WHERE g.id_tipo_gasto=t.id_tipo_gasto AND t.concepto_estimado='PEAJE' AND g.origen='OPERATIVO';
ALTER TABLE gasto DROP COLUMN id_tipo_gasto;
DROP TABLE tipo_gasto;
ALTER TABLE gasto ADD CONSTRAINT gasto_origen
CHECK(origen IN ('OPERATIVO','PEAJE','VIATICO','COMBUSTIBLE','MANTENIMIENTO'));
CREATE VIEW gasto_clasificado AS SELECT g.*, g.origen AS tipo_gasto,
CASE g.origen WHEN 'OPERATIVO' THEN 'Gastos adicionales' WHEN 'PEAJE' THEN 'Peajes'
WHEN 'VIATICO' THEN 'Viáticos' WHEN 'MANTENIMIENTO' THEN 'Mantenimientos y reparaciones'
ELSE 'Combustible' END AS nombre_tipo_gasto FROM gasto g;
