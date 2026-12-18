BEGIN;

CREATE FUNCTION asignar_vencimiento_factura() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.fecha_vencimiento := COALESCE(NEW.fecha_vencimiento, (NEW.fecha_emision + INTERVAL '1 month')::date);
    RETURN NEW;
END;
$$;

CREATE TRIGGER a00_vencimiento_factura
    BEFORE INSERT OR UPDATE OF fecha_emision, fecha_vencimiento ON factura
    FOR EACH ROW EXECUTE FUNCTION asignar_vencimiento_factura();

CREATE TRIGGER a00_vencimiento_factura
    BEFORE INSERT OR UPDATE OF fecha_emision, fecha_vencimiento ON factura_proveedor
    FOR EACH ROW EXECUTE FUNCTION asignar_vencimiento_factura();

-- La regularización cambia únicamente la fecha derivada de emisión.
ALTER TABLE factura DISABLE TRIGGER factura_cliente_guard;
ALTER TABLE factura_proveedor DISABLE TRIGGER documento_proveedor_historico_guard;

UPDATE factura SET fecha_vencimiento=(fecha_emision+INTERVAL '1 month')::date
WHERE fecha_vencimiento IS NULL;

UPDATE factura_proveedor SET fecha_vencimiento=(fecha_emision+INTERVAL '1 month')::date
WHERE fecha_vencimiento IS NULL;

ALTER TABLE factura ENABLE TRIGGER factura_cliente_guard;
ALTER TABLE factura_proveedor ENABLE TRIGGER documento_proveedor_historico_guard;

COMMIT;
