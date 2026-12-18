BEGIN;

ALTER TABLE factura_periodo_fuente
    ADD COLUMN IF NOT EXISTS ajuste_transporte_desde date
        CHECK (EXTRACT(DAY FROM ajuste_transporte_desde) = 1 AND ajuste_transporte_desde <= mes_servicio);

COMMIT;
