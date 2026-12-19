BEGIN;

-- La API completa las fechas omitidas. Un NULL explícito se conserva en facturas operativas.
CREATE OR REPLACE FUNCTION asignar_vencimiento_factura() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.historico THEN
        NEW.fecha_vencimiento := COALESCE(NEW.fecha_vencimiento, (NEW.fecha_emision + INTERVAL '1 month')::date);
    END IF;
    RETURN NEW;
END;
$$;

COMMIT;
