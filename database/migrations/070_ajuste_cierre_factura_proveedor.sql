BEGIN;

ALTER TABLE factura_proveedor
    ADD COLUMN importe_ajuste_cierre numeric(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN fecha_ajuste_cierre timestamptz,
    ADD COLUMN motivo_ajuste_cierre varchar(150),
    ADD COLUMN usuario_ajuste_cierre integer,
    ADD CONSTRAINT factura_proveedor_ajuste_cierre_check CHECK (
        (importe_ajuste_cierre = 0 AND fecha_ajuste_cierre IS NULL
            AND motivo_ajuste_cierre IS NULL AND usuario_ajuste_cierre IS NULL)
        OR (importe_ajuste_cierre > 0 AND importe_ajuste_cierre * 20 < total
            AND fecha_ajuste_cierre IS NOT NULL AND motivo_ajuste_cierre IS NOT NULL
            AND btrim(motivo_ajuste_cierre) <> '' AND usuario_ajuste_cierre IS NOT NULL)
    ),
    ADD CONSTRAINT factura_proveedor_usuario_ajuste_fkey FOREIGN KEY (usuario_ajuste_cierre) REFERENCES usuario(id_usuario);

COMMIT;
