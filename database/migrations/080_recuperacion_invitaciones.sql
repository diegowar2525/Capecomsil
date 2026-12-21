BEGIN;
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS correo_recuperacion_habilitado boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS usuario_recuperacion (
    id_usuario integer PRIMARY KEY REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    codigo_hash bytea NOT NULL CHECK (octet_length(codigo_hash) = 32),
    expira timestamptz NOT NULL,
    intentos integer NOT NULL DEFAULT 0 CHECK (intentos BETWEEN 0 AND 5)
);
CREATE TABLE IF NOT EXISTS usuario_invitacion (
    id_invitacion bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    correo varchar(254) NOT NULL,
    id_rol integer NOT NULL REFERENCES rol(id_rol),
    id_actor integer NOT NULL REFERENCES usuario(id_usuario),
    token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    fecha_creacion timestamptz NOT NULL DEFAULT clock_timestamp(),
    expira timestamptz NOT NULL,
    estado text NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','ACEPTADA','REVOCADA')),
    correo_enviado boolean NOT NULL DEFAULT false,
    id_usuario integer REFERENCES usuario(id_usuario)
);
CREATE INDEX IF NOT EXISTS usuario_invitacion_correo_idx ON usuario_invitacion(lower(correo));
CREATE OR REPLACE FUNCTION invalidar_recuperacion_usuario() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.correo IS DISTINCT FROM OLD.correo OR NEW.password_hash IS DISTINCT FROM OLD.password_hash
        OR NEW.activo IS DISTINCT FROM OLD.activo OR NEW.nombre_usuario IS DISTINCT FROM OLD.nombre_usuario
        OR NEW.id_rol IS DISTINCT FROM OLD.id_rol
        OR NEW.correo_recuperacion_habilitado IS DISTINCT FROM OLD.correo_recuperacion_habilitado THEN
        DELETE FROM usuario_recuperacion WHERE id_usuario = NEW.id_usuario;
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS usuario_invalidar_recuperacion ON usuario;
CREATE TRIGGER usuario_invalidar_recuperacion AFTER UPDATE ON usuario
FOR EACH ROW EXECUTE FUNCTION invalidar_recuperacion_usuario();
COMMIT;
