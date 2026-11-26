-- La asignación habitual es opcional y no altera el chofer registrado en los viajes.
ALTER TABLE vehiculo ADD COLUMN id_chofer_habitual integer
 CONSTRAINT vehiculo_chofer_habitual_fk REFERENCES chofer(id_chofer) ON DELETE RESTRICT;
CREATE INDEX vehiculo_chofer_habitual_idx ON vehiculo(id_chofer_habitual);
CREATE FUNCTION validar_chofer_habitual() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE activo boolean;
BEGIN
 IF NEW.id_chofer_habitual IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.id_chofer_habitual IS NOT DISTINCT FROM OLD.id_chofer_habitual THEN RETURN NEW; END IF;
 END IF;
 SELECT estado INTO activo FROM chofer WHERE id_chofer=NEW.id_chofer_habitual FOR SHARE;
 IF FOUND AND NOT activo THEN
  RAISE EXCEPTION 'El chofer habitual debe estar activo'
   USING ERRCODE='23514',CONSTRAINT='vehiculo_chofer_habitual_activo';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER vehiculo_chofer_habitual_activo BEFORE INSERT OR UPDATE OF id_chofer_habitual ON vehiculo
 FOR EACH ROW EXECUTE FUNCTION validar_chofer_habitual();
