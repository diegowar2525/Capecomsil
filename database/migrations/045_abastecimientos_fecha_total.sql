-- Conserva los importes históricos de gasto; elimina únicamente la hora.
ALTER TABLE abastecimiento_combustible ALTER COLUMN fecha_hora TYPE date USING fecha_hora::date;
ALTER TABLE abastecimiento_combustible ALTER COLUMN precio_por_galon TYPE numeric;
