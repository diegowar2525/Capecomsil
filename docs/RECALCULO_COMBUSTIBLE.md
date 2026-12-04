# Recálculo administrativo del combustible faltante

Desde server/:
```powershell
node scripts/recalcular-combustible.js --base capecomsil_ensayo_enero_reconstruido --periodo 2026-01
```
Simulación sin inserciones. Revisa candidatos (tramos, entregas, configuración histórica, importe), existentes, anulados y pendientes. No infiere agrupaciones: confirmar que los viajes son físicos y no filas duplicadas del Excel. No usar para rellenar los 88 registros de la antigua importación de enero.

Para aplicar, usar exactamente la huella de la simulación revisada:
```powershell
node scripts/recalcular-combustible.js --base capecomsil_ensayo_enero_reconstruido --periodo 2026-01 --aprobar HUELLA
```
Si cambia el plan, se rechaza. Repetir simulación después de aplicar: los costos existentes se preservan. No reutilizar la huella anterior. Para otros meses cambiar --periodo. El nombre de base es explícito; se recomienda primero ensayo. No estima anulados, no altera saldos iniciales ni abastecimientos, peajes, viáticos, remuneraciones o costos ya existentes. Usa los kilómetros históricos en tramo_viaje y la función de cálculo del modelo. Sin instante histórico, exige una única configuración que intersecte el día; si no hay o es ambigua, informa el caso. No crea configuraciones. Bloquea tablas durante la transacción; ejecutar fuera de horas de operación. Revisión y aprobación de recorridos previa a aplicar.

Pruebas: node --test test/recalculo-combustible.test.js. Cinco unitarias con cliente simulado; integración PostgreSQL aún pendiente.
