# Conciliación aplicada el 2 de diciembre de 2026

## Decisión vigente posterior: Santa Martha ANULADA con costos (057)

El usuario corrigió la interpretación: los nueve viajes de Santa Martha fueron anulados después de incurrir en costos. No deben figurar como realizados. La regla es permanente: conservar costos por defecto; sin ingresos ni liquidaciones por transportes anulados. La última instrucción mantiene combustible pendiente de estimación, sin asignar los 62 km. Ver [migración 057](../database/migrations/057_viajes_anulados_costos.md). Nuevo paquete: `.local-migracion/enero-2026-anulados-costos`; nuevo ensayo independiente, sin promoción a la principal. Las asociaciones por PCO0466 y las exclusiones 1626/1630/FLETE se conservan. Los párrafos siguientes registran decisiones anteriores y no autorizan promover el ensayo de 327 realizados.

## Estado vigente: sustitución por PCO0466 y conciliación sin incidencias

Aplicada la confirmación del usuario: TRANS 72–73 (8 de enero), 114–115 (11 de enero) y 136–137 (13 de enero) usan PCO0466 en lugar de RAB3947. Los comprobantes 1640, 1644 y 1650 se asocian respectivamente a esos viajes, manteniendo fechas y placas originales del comprobante. RAB3947 queda conservada en la evidencia original de cada fila; el motivo es sustitución de vehículo, no cambio de ruta.

1626 ($54) y 1630 ($24) se excluyen completos de gastos y coberturas por instrucción del usuario: posible correspondencia a diciembre, no hecho histórico demostrado. Se conservan comprobantes y coberturas originales en decisiones y exclusiones. FLETE 1661 ($120) sigue excluido, sin descuento salarial inventado.

Verificación final: simulación aprobada, pruebas unitarias de costos de enero 3/3 y ensayo PostgreSQL con dos importaciones, segunda sin inserciones. Total incluido/conciliado $7.085,71, exclusiones adicionales $198, total de referencia $7.283,71; cero incidencias. El indicador técnico `promovible` es true, pero no sustituye la autorización de promoción ni la validación integral pendiente. Base temporal eliminada, resultado conservado en `.local-migracion/enero-2026-decisiones/RESULTADO_IMPORTACION.json`. No se modificó la base principal.

Los apartados siguientes conservan la secuencia de decisiones anteriores y quedan sustituidos por este estado vigente cuando difieran.

## Decisión posterior: exclusión del FLETE

El usuario indicó descartar el costo 1661 de $120 por posible arreglo salarial con Guerrero. Se excluye del paquete económico y se conserva el original en decisiones y en `importacion_exclusion`; no se registra un descuento salarial no confirmado. Nuevo ensayo PostgreSQL, dos importaciones sin inserciones en la segunda: total incluido $7.163,71, cinco incidencias por $78, conciliado $7.085,71. El total original se reconcilia con $120 excluidos. Esta decisión sustituye las referencias siguientes al FLETE pendiente y al total de seis incidencias. No se modificó la base principal.

Estas decisiones sustituyen las asociaciones y exclusiones anteriores de estos comprobantes. No se modificó el Excel original ni la base principal. El ensayo v2 anterior permanece intacto.

## Cambios

- 1627: $54 de viáticos, $27 por día (2 y 3 de enero), peaje cero. En comprobantes VIATICO con todos los recorridos identificados a peaje cero se conserva el importe como alimentación; no se transforma automáticamente el exceso sobre $12 en peaje. La ausencia de recorrido no prueba peaje cero.
- Santa Martha, TRANS 29,30,45,46,47,48,81,82,83: viajes realizados según confirmación del usuario. Se conserva el registro anterior en `decisiones_aplicadas` y en PostgreSQL `importacion_decision`.
- 1645 → TRANS 111, 11 de enero; 1637 → 31–32, 4 de enero; 1660 → 188–189, 19 de enero. Estas últimas conservan RAB3947 y cambian de Arévalo a Vicuña por instrucción expresa; el comprobante conserva su placa original JAA2001.
- 1651 → 124–125, 13 de enero; 1666 → 209–210, 21 de enero; 1673 → 256–257, 26 de enero; 1681 → 275–276, 28 de enero. Fechas originales de desembolso intactas.
- 1626,1630,1640,1644,1650 permanecen sin viaje asociado. Sus viáticos siguen registrados por chofer/día y sus peajes permanecen en incidencias; no se elimina dinero ni se inventa viaje.
- ARCH 1665: gasto adicional $50. VERIPET 1684: compra de repuesto $140, gasto adicional.
- FLETE 1661: se usa la alternativa autorizada de conservar a Guerrero en TRANS 165–166 y 206–207. El modelo de remuneración diaria no representa por sí mismo el pago de $120 al reemplazo. El comprobante se mantiene una vez en incidencias, sin atribuirlo a gastos adicionales ni sumar una remuneración inventada.

## Preparación reproducible

`preparar-importacion-enero.py` ejecuta `decisiones-enero.py` después de la conciliación base. Rechaza otra huella de Excel y la aplicación doble de decisiones. `importacion.json`, `DECISIONES_APLICADAS.json` y los CSV `*_final.csv` contienen el resultado corregido; los otros CSV y `CONCILIACION.md` corresponden a la auditoría base anterior a estas correcciones.

Paquete: `.local-migracion/enero-2026-decisiones/importacion.json`.

## Verificación ejecutada

- Simulación con controles de decisiones, importes por comprobante, resoluciones, evidencia, documentos y pagos: aprobada.
- `node --test test/costos-enero-unit.test.js`: 3/3 aprobadas.
- PostgreSQL independiente mediante `ensayar-importacion-costos.js`: dos importaciones; segunda sin inserciones, conteos invariantes, liquidaciones y conservación comprobadas. Base temporal eliminada al finalizar.
- Resultado final: 327 viajes realizados, 1.109.000 galones, $25.592 de transporte, 13 liquidaciones. Remuneración total $6.039,25, 217 registros diarios.
- Desembolsos fuente conservados: $7.283,71. Pendientes: seis incidencias por $198 ($78 de peajes sin viaje y $120 FLETE). Conciliado: $7.085,71. El paquete sigue marcado como no promovible.
- Informe conservado en `.local-migracion/enero-2026-decisiones/RESULTADO_IMPORTACION.json`.

No se ejecutó la suite integral ni el frontend en este cambio limitado a importación histórica. No se ejecutó `promover-enero.js`. Las incidencias son evidencia conservada; no equivalen a pagos contabilizados en los informes del sistema.
