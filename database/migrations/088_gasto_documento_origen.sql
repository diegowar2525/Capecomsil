BEGIN;
-- El gasto conserva su vehículo. El documento indica si se pagó fuera de Mechita.
CREATE TABLE gasto_documento_origen (
    id_gasto integer PRIMARY KEY REFERENCES gasto,
    id_factura_proveedor integer NOT NULL REFERENCES factura_proveedor,
    pago_directo boolean NOT NULL
);
CREATE INDEX gasto_documento_factura ON gasto_documento_origen(id_factura_proveedor);
COMMIT;
