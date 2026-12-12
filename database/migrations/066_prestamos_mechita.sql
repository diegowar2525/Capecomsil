BEGIN;

CREATE TABLE IF NOT EXISTS prestamo_mechita (
    id_factura_proveedor integer PRIMARY KEY REFERENCES factura_proveedor(id_factura_proveedor),
    tipo_prestamo_mechita text NOT NULL,
    mes_sueldos date,
    respaldo_prestamo text NOT NULL CHECK (btrim(respaldo_prestamo) <> ''),
    CHECK (
        (tipo_prestamo_mechita = 'SUELDOS' AND mes_sueldos IS NOT NULL AND EXTRACT(DAY FROM mes_sueldos) = 1)
        OR (tipo_prestamo_mechita = 'OTROS' AND mes_sueldos IS NULL)
    )
);

COMMIT;
