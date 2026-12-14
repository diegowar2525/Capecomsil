BEGIN;

CREATE TABLE conciliacion_historica_grupo (
    id_grupo text PRIMARY KEY,
    diferencia_neta numeric(14,2) NOT NULL,
    respaldo text NOT NULL CHECK (btrim(respaldo) <> '')
);

CREATE TABLE conciliacion_historica_grupo_factura (
    id_factura integer PRIMARY KEY REFERENCES factura(id_factura),
    id_grupo text NOT NULL REFERENCES conciliacion_historica_grupo(id_grupo)
);

CREATE TABLE conciliacion_historica_grupo_liquidacion (
    id_liquidacion integer PRIMARY KEY REFERENCES liquidacion(id_liquidacion),
    id_grupo text NOT NULL REFERENCES conciliacion_historica_grupo(id_grupo)
);

CREATE OR REPLACE VIEW factura_liquidacion_consulta AS
    SELECT id_factura, id_liquidacion, vigente, false conciliacion_historica, NULL::text cliente_documento,
        NULL::text id_grupo, NULL::numeric diferencia_neta
    FROM factura_liquidacion
    UNION ALL
    SELECT h.id_factura, h.id_liquidacion, f.estado='REGISTRADA', true, h.cliente_documento, NULL, NULL
    FROM factura_liquidacion_historica h JOIN factura f USING(id_factura)
    UNION ALL
    SELECT f.id_factura, gl.id_liquidacion, f.estado='REGISTRADA', true, NULL, gf.id_grupo, cg.diferencia_neta
    FROM conciliacion_historica_grupo_factura gf JOIN factura f USING(id_factura)
    JOIN conciliacion_historica_grupo_liquidacion gl USING(id_grupo)
    JOIN conciliacion_historica_grupo cg USING(id_grupo);

COMMIT;
