CREATE OR REPLACE FUNCTION asignar_vencimiento_factura() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.fecha_vencimiento := COALESCE(NEW.fecha_vencimiento, (NEW.fecha_emision + INTERVAL '1 month')::date);
    RETURN NEW;
END;
$$;
