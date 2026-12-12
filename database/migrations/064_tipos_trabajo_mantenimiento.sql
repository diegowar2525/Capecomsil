BEGIN;

CREATE TABLE tipo_trabajo_mantenimiento (
    id_tipo_trabajo_mantenimiento integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre varchar(100) NOT NULL CHECK (btrim(nombre) <> ''),
    estado boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX tipo_trabajo_mantenimiento_nombre_key
    ON tipo_trabajo_mantenimiento (lower(regexp_replace(btrim(nombre), '[[:space:]]+', ' ', 'g')));

ALTER TABLE mantenimiento ADD COLUMN id_tipo_trabajo_mantenimiento integer
    REFERENCES tipo_trabajo_mantenimiento(id_tipo_trabajo_mantenimiento);
CREATE INDEX mantenimiento_tipo_trabajo_idx ON mantenimiento(id_tipo_trabajo_mantenimiento);

INSERT INTO tipo_trabajo_mantenimiento(nombre)
SELECT DISTINCT ON (lower(nombre)) nombre
FROM (SELECT regexp_replace(btrim(tipo), '[[:space:]]+', ' ', 'g') AS nombre FROM mantenimiento) existentes
WHERE nombre <> ''
ORDER BY lower(nombre), nombre;

CREATE FUNCTION incorporar_tipo_trabajo_heredado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.id_tipo_trabajo_mantenimiento IS NULL AND btrim(NEW.tipo) <> '' THEN
        INSERT INTO tipo_trabajo_mantenimiento(nombre)
        VALUES (regexp_replace(btrim(NEW.tipo), '[[:space:]]+', ' ', 'g'))
        ON CONFLICT DO NOTHING;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER mantenimiento_catalogar_tipo_heredado AFTER INSERT OR UPDATE OF tipo ON mantenimiento
    FOR EACH ROW EXECUTE FUNCTION incorporar_tipo_trabajo_heredado();

COMMIT;
