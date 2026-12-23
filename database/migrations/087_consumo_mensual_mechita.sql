BEGIN;
INSERT INTO categoria_compra(codigo,nombre) VALUES ('CONSUMO_MENSUAL','Consumo mensual')
ON CONFLICT (lower(btrim(nombre))) DO UPDATE SET codigo='CONSUMO_MENSUAL',estado=true
WHERE categoria_compra.codigo IS NULL;

-- El vínculo se guarda aparte para conservar los documentos históricos inmutables.
CREATE TABLE consumo_mechita (
    id_factura_proveedor integer PRIMARY KEY REFERENCES factura_proveedor,
    periodo date NOT NULL CHECK (extract(day FROM periodo)=1),
    vigente boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX consumo_mechita_mes_activo ON consumo_mechita(periodo) WHERE vigente;

CREATE FUNCTION actualizar_consumo_mechita() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='UPDATE' THEN
        UPDATE consumo_mechita SET vigente=NEW.estado='REGISTRADA'
        WHERE id_factura_proveedor=NEW.id_factura_proveedor;
    ELSIF NEW.historico AND NEW.hoja_origen='CHEQUES' AND NEW.archivo_origen='ENERO -2026-new.xlsm' THEN
        INSERT INTO consumo_mechita(id_factura_proveedor,periodo,vigente)
        SELECT NEW.id_factura_proveedor,x.periodo,NEW.estado='REGISTRADA'
        FROM consumo_mechita_origen x JOIN proveedor p ON p.id_proveedor=NEW.id_proveedor
        WHERE upper(btrim(p.nombre))='MECHITA' AND x.numero=NEW.numero_factura AND x.total=NEW.total;
    END IF;
    RETURN NEW;
END $$;
-- CHEQUES, filas 38 y 39. No inferir el período a partir del importe o de la palabra diésel.
CREATE VIEW consumo_mechita_origen(numero,total,periodo) AS VALUES
    ('180936',7108.74,DATE '2025-09-01'), ('180938',6231.97,DATE '2025-11-01');
INSERT INTO consumo_mechita(id_factura_proveedor,periodo,vigente)
SELECT f.id_factura_proveedor,x.periodo,f.estado='REGISTRADA'
FROM factura_proveedor f JOIN proveedor p USING(id_proveedor)
JOIN consumo_mechita_origen x ON f.numero_factura=x.numero AND f.total=x.total
WHERE f.historico AND f.hoja_origen='CHEQUES' AND f.archivo_origen='ENERO -2026-new.xlsm'
    AND upper(btrim(p.nombre))='MECHITA';
CREATE TRIGGER sincronizar_consumo_mechita AFTER INSERT OR UPDATE OF estado ON factura_proveedor
    FOR EACH ROW EXECUTE FUNCTION actualizar_consumo_mechita();
COMMIT;
