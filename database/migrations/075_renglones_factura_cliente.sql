BEGIN;

ALTER TABLE factura ADD COLUMN IF NOT EXISTS renglones jsonb CHECK (renglones IS NULL OR (jsonb_typeof(renglones)='array' AND jsonb_array_length(renglones)>0));

CREATE OR REPLACE FUNCTION validar_totales_factura_empresa() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE f factura%ROWTYPE; t record; r record;
BEGIN
    SELECT * INTO f FROM factura WHERE id_factura=NEW.id_factura;
    SELECT count(*) cantidad,sum(l.valor_transporte+l.recargo) subtotal,sum(l.retencion) retencion,sum(l.total_liquidacion) neto
    INTO t FROM factura_liquidacion fl JOIN liquidacion l USING(id_liquidacion) WHERE fl.id_factura=f.id_factura;
    IF f.historico THEN
        IF t.cantidad<>0 THEN RAISE EXCEPTION 'Un documento histórico no admite liquidaciones' USING ERRCODE='23514'; END IF;
        RETURN NULL;
    END IF;
    IF f.renglones IS NOT NULL THEN
        SELECT SUM((x->>'importe')::numeric) neto,
            COALESCE(SUM((x->>'importe')::numeric) FILTER (WHERE x->>'id_liquidacion' IS NULL),0) pendiente,
            COUNT(*) FILTER (WHERE x->>'id_liquidacion' IS NOT NULL) vinculadas
        INTO r FROM jsonb_array_elements(f.renglones) x;
        IF r.neto IS DISTINCT FROM f.valor_neto OR r.vinculadas<>t.cantidad
            OR (f.retencion,f.subtotal,f.valor_neto) IS DISTINCT FROM
                (COALESCE(t.retencion,0),COALESCE(t.subtotal,0)+r.pendiente,COALESCE(t.neto,0)+r.pendiente)
            OR EXISTS (
                SELECT 1 FROM jsonb_array_elements(f.renglones) x
                WHERE x->>'id_liquidacion' IS NOT NULL AND NOT EXISTS (
                    SELECT 1 FROM factura_liquidacion fl JOIN liquidacion l USING(id_liquidacion)
                    WHERE fl.id_factura=f.id_factura AND l.id_liquidacion=(x->>'id_liquidacion')::int
                        AND l.total_liquidacion=(x->>'importe')::numeric
                )
            ) THEN
            RAISE EXCEPTION 'Importes inconsistentes con los renglones de la factura'
                USING ERRCODE='23514',CONSTRAINT='factura_cliente_liquidacion';
        END IF;
        RETURN NULL;
    END IF;
    IF t.cantidad=0 OR (f.subtotal,f.retencion,f.valor_neto) IS DISTINCT FROM (t.subtotal,t.retencion,t.neto) THEN
        RAISE EXCEPTION 'Importes inconsistentes con las liquidaciones' USING ERRCODE='23514',CONSTRAINT='factura_cliente_liquidacion';
    END IF;
    RETURN NULL;
END;
$$;

COMMIT;
