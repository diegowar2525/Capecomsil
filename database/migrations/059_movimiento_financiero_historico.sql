CREATE TABLE movimiento_financiero_historico (
    id_movimiento_financiero_historico integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fecha date NOT NULL,
    concepto text NOT NULL CHECK (concepto IN ('PRESTAMO', 'ANTICIPO_SUELDO')),
    beneficiario text NOT NULL CHECK (btrim(beneficiario) <> ''),
    monto numeric(14,2) NOT NULL CHECK (monto > 0 AND monto <> 'NaN'),
    numero_cheque text NOT NULL CHECK (btrim(numero_cheque) <> ''),
    observacion text
);
