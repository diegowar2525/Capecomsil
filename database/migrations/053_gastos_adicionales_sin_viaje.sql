-- Los gastos adicionales son independientes de los viajes; peajes conservan su vínculo.
UPDATE gasto SET id_viaje=NULL WHERE origen='OPERATIVO' AND id_viaje IS NOT NULL;
ALTER TABLE gasto ADD CONSTRAINT gasto_adicional_sin_viaje
CHECK (origen <> 'OPERATIVO' OR id_viaje IS NULL);
