BEGIN;
-- Ajustes de conciliación sin movimiento de caja ni modificación de gastos operativos.
CREATE TABLE ajuste_conciliacion_mechita (
    referencia text PRIMARY KEY,
    fecha date NOT NULL,
    importe numeric(14,2) NOT NULL CHECK (importe <> 0 AND importe <> 'NaN'::numeric),
    motivo text NOT NULL CHECK (btrim(motivo) <> '')
);
COMMIT;
