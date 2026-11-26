-- Ejecutar dentro de una transacción. No modifica distancias ni referencias.
ALTER TABLE trayecto ALTER COLUMN nombre TYPE varchar(303);

CREATE FUNCTION generar_nombre_trayecto() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE origen text; destino text;
BEGIN
    SELECT nombre INTO origen FROM terminal WHERE id_terminal=NEW.id_terminal_origen;
    IF NEW.id_gasolinera_origen IS NOT NULL THEN
        SELECT nombre INTO origen FROM gasolinera WHERE id_gasolinera=NEW.id_gasolinera_origen;
    END IF;
    SELECT nombre INTO destino FROM terminal WHERE id_terminal=NEW.id_terminal_destino;
    IF NEW.id_gasolinera_destino IS NOT NULL THEN
        SELECT nombre INTO destino FROM gasolinera WHERE id_gasolinera=NEW.id_gasolinera_destino;
    END IF;
    IF origen IS NULL OR destino IS NULL THEN
        RAISE EXCEPTION 'El terminal o la gasolinera del trayecto no existe'
            USING ERRCODE = '23503', TABLE = 'trayecto';
    END IF;
    NEW.nombre := btrim(origen) || ' → ' || btrim(destino);
    RETURN NEW;
END $$;
CREATE TRIGGER trayecto_nombre_automatico BEFORE INSERT OR UPDATE ON trayecto
FOR EACH ROW EXECUTE FUNCTION generar_nombre_trayecto();

CREATE FUNCTION actualizar_nombres_trayectos() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_TABLE_NAME='terminal' THEN
        UPDATE trayecto SET nombre=nombre
        WHERE id_terminal_origen=NEW.id_terminal OR id_terminal_destino=NEW.id_terminal;
    ELSE
        UPDATE trayecto SET nombre=nombre
        WHERE id_gasolinera_origen=NEW.id_gasolinera OR id_gasolinera_destino=NEW.id_gasolinera;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER terminal_actualizar_trayectos AFTER UPDATE OF nombre ON terminal
FOR EACH ROW WHEN (OLD.nombre IS DISTINCT FROM NEW.nombre) EXECUTE FUNCTION actualizar_nombres_trayectos();
CREATE TRIGGER gasolinera_actualizar_trayectos AFTER UPDATE OF nombre ON gasolinera
FOR EACH ROW WHEN (OLD.nombre IS DISTINCT FROM NEW.nombre) EXECUTE FUNCTION actualizar_nombres_trayectos();

UPDATE trayecto SET nombre=nombre;
