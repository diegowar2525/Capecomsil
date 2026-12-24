-- Instalación del registro centralizado; NO ejecuta ni marca migraciones históricas.
BEGIN;
CREATE TABLE IF NOT EXISTS public.schema_migrations (
    version integer PRIMARY KEY CHECK (version > 0),
    archivo text NOT NULL CHECK (btrim(archivo) <> ''),
    aplicado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
    aplicado_por text NOT NULL DEFAULT current_user,
    observaciones text
);
COMMIT;
