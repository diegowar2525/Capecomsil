BEGIN;

CREATE TABLE IF NOT EXISTS factura_liquidacion_historica (
    id_factura integer NOT NULL REFERENCES factura(id_factura),
    id_liquidacion integer NOT NULL REFERENCES liquidacion(id_liquidacion),
    cliente_documento text CHECK (cliente_documento IS NULL OR btrim(cliente_documento) <> ''),
    respaldo text NOT NULL CHECK (btrim(respaldo) <> ''),
    PRIMARY KEY (id_factura, id_liquidacion),
    UNIQUE (id_liquidacion)
);

CREATE OR REPLACE VIEW factura_liquidacion_consulta AS
    SELECT id_factura, id_liquidacion, vigente, false conciliacion_historica, NULL::text cliente_documento
    FROM factura_liquidacion
    UNION ALL
    SELECT h.id_factura, h.id_liquidacion, f.estado='REGISTRADA', true, h.cliente_documento
    FROM factura_liquidacion_historica h JOIN factura f USING(id_factura);

CREATE FUNCTION validar_conciliacion_factura_historica() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE f factura%ROWTYPE; t record;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT * INTO STRICT f FROM factura WHERE id_factura=NEW.id_factura FOR UPDATE;
    IF NOT f.historico OR f.estado <> 'REGISTRADA' THEN
        RAISE EXCEPTION 'La conciliación requiere una factura histórica vigente' USING ERRCODE='23514';
    END IF;
    SELECT bool_and(l.estado='CONFIRMADA' AND g.id_empresa IS NOT DISTINCT FROM f.id_empresa
                AND NOT EXISTS (SELECT 1 FROM factura_liquidacion a WHERE a.id_liquidacion=l.id_liquidacion AND a.vigente)) compatible,
           SUM(l.valor_transporte+l.recargo) subtotal, SUM(l.retencion) retencion, SUM(l.total_liquidacion) neto
    INTO t FROM factura_liquidacion_historica h JOIN liquidacion l USING(id_liquidacion)
    JOIN gasolinera g USING(id_gasolinera) WHERE h.id_factura=f.id_factura;
    IF t.compatible IS DISTINCT FROM true OR (t.subtotal,t.retencion,t.neto) IS DISTINCT FROM (f.subtotal,f.retencion,f.valor_neto) THEN
        RAISE EXCEPTION 'Las liquidaciones históricas deben ser compatibles y cuadrar con los importes de la factura' USING ERRCODE='23514';
    END IF;
    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER conciliacion_factura_historica_guard
AFTER INSERT OR UPDATE ON factura_liquidacion_historica DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validar_conciliacion_factura_historica();

COMMIT;
