ALTER TABLE movimiento_financiero_historico
    DROP CONSTRAINT movimiento_financiero_historico_concepto_check,
    ALTER COLUMN numero_cheque DROP NOT NULL,
    ADD COLUMN numero_comprobante text,
    ADD CONSTRAINT movimiento_financiero_historico_concepto_check
        CHECK (concepto IN ('PRESTAMO', 'ANTICIPO_SUELDO', 'PRESTAMO_RECIBIDO', 'PAGO_SUELDO')),
    ADD CONSTRAINT movimiento_financiero_historico_referencia_check
        CHECK (NULLIF(btrim(numero_cheque), '') IS NOT NULL OR NULLIF(btrim(numero_comprobante), '') IS NOT NULL);
