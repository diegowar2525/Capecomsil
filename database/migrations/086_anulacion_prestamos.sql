BEGIN;
ALTER TABLE prestamo
    ADD COLUMN fecha_anulacion timestamptz,
    ADD COLUMN motivo_anulacion varchar(150),
    ADD COLUMN anulado_por integer REFERENCES usuario(id_usuario),
    ADD CONSTRAINT prestamo_anulacion_completa CHECK (
        (fecha_anulacion IS NULL AND motivo_anulacion IS NULL AND anulado_por IS NULL)
        OR (fecha_anulacion IS NOT NULL AND NULLIF(btrim(motivo_anulacion),'') IS NOT NULL AND anulado_por IS NOT NULL)
    );
CREATE OR REPLACE VIEW flujo_prestamo AS
SELECT id_prestamo,persona,fecha,numero_cheque,tipo='RECIBIDO' entrada,monto,'Préstamo' movimiento FROM prestamo WHERE fecha_anulacion IS NULL
UNION ALL
SELECT p.id_prestamo,p.persona,d.fecha,d.numero_cheque,p.tipo='OTORGADO',d.monto,'Devolución'
FROM devolucion_prestamo d JOIN prestamo p USING(id_prestamo) WHERE p.fecha_anulacion IS NULL;
COMMIT;
