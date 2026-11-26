ALTER TABLE factura_proveedor ADD COLUMN importe_final_sin_desglose boolean NOT NULL DEFAULT false;
-- Resoluciones conservadas separadamente de las estimaciones recalculables.
CREATE TABLE costo_resolucion (
 id_resolucion integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_viaje integer REFERENCES viaje(id_viaje),
 id_viatico_chofer integer REFERENCES viatico_chofer(id_viatico_chofer),
 id_factura_proveedor integer REFERENCES factura_proveedor(id_factura_proveedor),
 id_gasto integer UNIQUE REFERENCES gasto(id_gasto),
 estimado numeric(14,2) NOT NULL CHECK(estimado>=0),
 importe_real numeric(14,2) NOT NULL CHECK(importe_real>=0),
 motivo text,
 estado text NOT NULL DEFAULT 'VIGENTE' CHECK(estado IN ('VIGENTE','ANULADA')),
 fecha_creacion timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
 id_usuario integer REFERENCES usuario(id_usuario),
 CHECK(num_nonnulls(id_viaje,id_viatico_chofer)=1),
 CHECK((importe_real=0 AND id_factura_proveedor IS NULL AND id_gasto IS NULL AND length(trim(motivo))>0)
    OR (importe_real>0 AND id_factura_proveedor IS NOT NULL AND id_gasto IS NOT NULL))
);
CREATE UNIQUE INDEX costo_resolucion_viaje ON costo_resolucion(id_viaje) WHERE estado='VIGENTE';
CREATE UNIQUE INDEX costo_resolucion_viatico ON costo_resolucion(id_viatico_chofer) WHERE estado='VIGENTE';
-- Abastecimiento: factura económica, sin asignarla artificialmente a un viaje.
CREATE TABLE abastecimiento_factura (
 id_abastecimiento_combustible integer PRIMARY KEY REFERENCES abastecimiento_combustible(id_abastecimiento_combustible),
 id_factura_proveedor integer NOT NULL UNIQUE REFERENCES factura_proveedor(id_factura_proveedor)
);
CREATE FUNCTION anular_resoluciones_factura() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.estado='ANULADA' AND OLD.estado<>'ANULADA' THEN
   IF EXISTS(SELECT 1 FROM abastecimiento_factura af JOIN abastecimiento_combustible a USING(id_abastecimiento_combustible)
       JOIN gasto g ON g.id_gasto=a.id_gasto WHERE af.id_factura_proveedor=NEW.id_factura_proveedor AND g.estado='REGISTRADO') THEN
     RAISE EXCEPTION 'Anule primero el abastecimiento asociado' USING ERRCODE='23514';
   END IF;
   UPDATE gasto SET estado='ANULADO', motivo_anulacion='Factura de proveedor anulada',fecha_anulacion=CURRENT_TIMESTAMP
     WHERE id_gasto IN(SELECT id_gasto FROM costo_resolucion WHERE id_factura_proveedor=NEW.id_factura_proveedor AND estado='VIGENTE');
   UPDATE costo_resolucion SET estado='ANULADA' WHERE id_factura_proveedor=NEW.id_factura_proveedor AND estado='VIGENTE';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER factura_resoluciones AFTER UPDATE ON factura_proveedor FOR EACH ROW EXECUTE FUNCTION anular_resoluciones_factura();
