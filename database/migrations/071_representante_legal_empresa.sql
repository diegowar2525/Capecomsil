BEGIN;

ALTER TABLE empresa
    ADD COLUMN IF NOT EXISTS representante_legal varchar(150);

COMMIT;
