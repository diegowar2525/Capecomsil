-- El importe final permanece en gasto.monto; no se recalculan gastos históricos.
ALTER TABLE abastecimiento_combustible DROP COLUMN precio_por_galon;
