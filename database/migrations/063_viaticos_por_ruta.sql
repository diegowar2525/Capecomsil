BEGIN;

CREATE TABLE politica_viatico_ruta (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    vigente_desde timestamp NOT NULL DEFAULT timezone('America/Guayaquil', clock_timestamp())
);
INSERT INTO politica_viatico_ruta DEFAULT VALUES;

CREATE TABLE configuracion_viatico_trayecto (
    id_configuracion_viatico_trayecto integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_trayecto integer NOT NULL REFERENCES trayecto(id_trayecto) ON DELETE CASCADE,
    importe numeric(12,2) NOT NULL CHECK (importe >= 0),
    vigente_desde timestamp NOT NULL,
    vigente_hasta timestamp,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    EXCLUDE USING gist (id_trayecto WITH =, tsrange(vigente_desde, vigente_hasta, '[)') WITH &&)
);
CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_viatico_trayecto
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_trayecto');

ALTER TABLE viatico_chofer
    ALTER COLUMN id_configuracion_viatico DROP NOT NULL,
    ALTER COLUMN importe_diario_aplicado DROP NOT NULL,
    DROP CONSTRAINT viatico_chofer_check,
    ADD CONSTRAINT viatico_chofer_check CHECK (
        (id_configuracion_viatico IS NULL AND importe_diario_aplicado IS NULL AND total >= 0)
        OR (id_configuracion_viatico IS NOT NULL AND importe_diario_aplicado IS NOT NULL
            AND (total = 0 OR total = importe_diario_aplicado))
    );
ALTER TABLE costo_viaje ADD COLUMN id_configuracion_viatico_trayecto integer
    REFERENCES configuracion_viatico_trayecto(id_configuracion_viatico_trayecto)
    CHECK (id_configuracion_viatico_trayecto IS NULL OR tipo_costo = 'VIATICO');

CREATE FUNCTION iniciar_viatico_trayecto(p_trayecto integer, p_desde timestamp DEFAULT NULL) RETURNS void
LANGUAGE sql AS $$
    INSERT INTO configuracion_viatico_trayecto (id_trayecto, importe, vigente_desde)
    SELECT id_trayecto, importe, COALESCE(p_desde, p.vigente_desde)
    FROM (
        SELECT t.id_trayecto, CASE
            WHEN upper(g.nombre) IN ('BBHY SILVAN 1', 'BABAHOYO', 'BUCAY')
                OR (upper(o.nombre) IN ('LA TRONCAL', 'PASCUALES')
                    AND regexp_replace(upper(g.nombre), '[[:space:]]+', ' ', 'g') = 'BABA SILVAN 2') THEN 12
            WHEN upper(g.nombre) IN ('1PETRILLO', '2PETRILLO', 'PETRILLO1') THEN 15
            WHEN upper(o.nombre) = 'PASCUALES'
                AND upper(g.nombre) IN ('RIO VERDE', 'RÍO VERDE', 'KM. 48', 'MECHITA', 'ROCIO', 'ROCÍO',
                                       'SAN JACINTO', 'CECILIA', 'CADME CORP') THEN 15
            WHEN upper(o.nombre) = 'LA TRONCAL' AND upper(g.nombre) IN ('BALOSA', 'PASAJE', 'GRANDCENTRAL') THEN 15
        END AS importe
        FROM trayecto t JOIN terminal o ON o.id_terminal = t.id_terminal_origen
        JOIN gasolinera g ON g.id_gasolinera = t.id_gasolinera_destino
        WHERE t.id_trayecto = p_trayecto
    ) candidatos CROSS JOIN politica_viatico_ruta p
    WHERE importe IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM configuracion_viatico_trayecto c WHERE c.id_trayecto = candidatos.id_trayecto
    );
$$;

CREATE FUNCTION iniciar_viatico_trayecto_nuevo() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM iniciar_viatico_trayecto(NEW.id_trayecto, timezone('America/Guayaquil',clock_timestamp()));
    RETURN NEW;
END;
$$;
CREATE TRIGGER trayecto_viatico_inicial AFTER INSERT ON trayecto
    FOR EACH ROW EXECUTE FUNCTION iniciar_viatico_trayecto_nuevo();

CREATE FUNCTION proteger_ambito_viatico_trayecto() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.id_terminal_origen, NEW.id_gasolinera_origen, NEW.id_terminal_destino, NEW.id_gasolinera_destino)
          IS DISTINCT FROM
       (OLD.id_terminal_origen, OLD.id_gasolinera_origen, OLD.id_terminal_destino, OLD.id_gasolinera_destino)
       AND EXISTS (SELECT 1 FROM configuracion_viatico_trayecto WHERE id_trayecto = OLD.id_trayecto) THEN
        RAISE EXCEPTION 'Cree otro trayecto para cambiar el origen o destino del viático'
            USING ERRCODE='23514', CONSTRAINT='trayecto_historial';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trayecto_ambito_viatico BEFORE UPDATE ON trayecto
    FOR EACH ROW EXECUTE FUNCTION proteger_ambito_viatico_trayecto();

SELECT iniciar_viatico_trayecto(id_trayecto) FROM trayecto;

COMMIT;
