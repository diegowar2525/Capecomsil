BEGIN;

CREATE TABLE IF NOT EXISTS factura_periodo_fuente (
    id_factura integer PRIMARY KEY REFERENCES factura(id_factura),
    mes_servicio date NOT NULL CHECK (EXTRACT(DAY FROM mes_servicio) = 1),
    gasolinera_documento text NOT NULL CHECK (btrim(gasolinera_documento) <> ''),
    respaldo text NOT NULL CHECK (btrim(respaldo) <> '')
);

COMMIT;
