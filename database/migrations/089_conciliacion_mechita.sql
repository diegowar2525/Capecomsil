BEGIN;
-- Cada referencia representa un pago financiado, un préstamo o una diferencia provisional.
CREATE TABLE conciliacion_mechita_origen (
    referencia text PRIMARY KEY,
    id_pago_proveedor integer UNIQUE REFERENCES pago_proveedor,
    id_prestamo integer UNIQUE REFERENCES prestamo,
    id_gasto integer UNIQUE REFERENCES gasto,
    CHECK (num_nonnulls(id_pago_proveedor,id_prestamo,id_gasto)=1)
);
COMMIT;
