ALTER TABLE movimiento_financiero_historico
    DROP CONSTRAINT movimiento_financiero_historico_concepto_check,
    ADD CONSTRAINT movimiento_financiero_historico_concepto_check
        CHECK (concepto IN ('PRESTAMO', 'ANTICIPO_SUELDO', 'PRESTAMO_RECIBIDO', 'PAGO_SUELDO', 'DESEMBOLSO_PENDIENTE'));
