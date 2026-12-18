BEGIN;

ALTER TABLE factura_periodo_fuente
    ADD COLUMN IF NOT EXISTS servicio_sin_viajes boolean NOT NULL DEFAULT false;

COMMIT;
