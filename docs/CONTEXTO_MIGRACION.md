# Capecomsil — Continuidad técnica: vigencias y migración de enero de 2026

**Corte:** 1 de diciembre de 2026. **Próxima tarea: paso 3, adaptación del frontend.** Este documento recoge las decisiones de la conversación y los contratos de los paquetes entregados; verificar su presencia efectiva en el repositorio local antes de actuar.

## 1. Objetivo y estado

Adaptar la migración histórica de `ENERO -2026-new.xlsm` al sistema actual, que genera costos operativos automáticamente y permite resolver los que corresponden. Antes de modificar el importador, se decidió unificar las vigencias de configuraciones y tarifas en todas las capas.

| Paso | Estado |
|---|---|
| 1. PostgreSQL: migración 055 y corrección | Aplicado en entorno del usuario; test SQL terminó en ROLLBACK según reporte, sin error posterior comunicado |
| 2. Backend | 19/19 unitarias y 1/1 integración real aprobadas según salida de terminal del usuario |
| 3. Frontend | Pendiente; tarea inmediata |
| 4. Validación integral y actualización de suite anterior | Pendiente |
| 5. Adaptación del importador histórico | Pendiente |
| 6. Ejecución y conciliación en ensayo | Pendiente |

No se ha autorizado despliegue a producción. Las pruebas específicas aprobadas no equivalen a validar todo el sistema.

## 2. Contrato de vigencias aprobado

Las configuraciones deben comenzar automáticamente en la fecha y hora actuales de Ecuador (`America/Guayaquil`) y cerrar la vigencia anterior del mismo ámbito, sin borrar ni anular la fila histórica. Se permiten múltiples cambios intradía. La migración histórica puede indicar fechas explícitas, pero no saltarse integridad ni solapamientos.

| Tabla | Ámbito |
|---|---|
| `configuracion_combustible` | Global |
| `configuracion_viatico` | Global |
| `configuracion_remuneracion` | Global |
| `configuracion_peaje_trayecto` | Trayecto |
| `tarifa` | Gasolinera y terminal |
| `tarifa_capacidad` | Gasolinera y capacidad |
| `modalidad_tarifa_gasolinera` | Gasolinera |

- `vigente_desde` y `vigente_hasta`: TIMESTAMP civil de Ecuador; intervalo semiabierto `[inicio, fin)`, `tsrange(vigente_desde, vigente_hasta, '[)')`. NULL en el fin significa intervalo abierto. El fin de una vigencia coincide con el inicio de la siguiente.
- `fecha_inicio` y `fecha_fin` siguen siendo DATE para compatibilidad de presentación. `fecha_fin` es el último día tocado por el intervalo y puede coincidir con el inicio de otra vigencia. No sirven para elegir configuraciones intradía.
- `gestionar_vigencia_instante()` centraliza el alta ordinaria y cierre automático dentro de la transacción. Omitir fechas e instantes en INSERT ordinarios. Si hay períodos futuros que solapan o referencias incompatibles, se rechaza la operación.
- Carga histórica: una fecha final inclusiva se transforma en el inicio del día siguiente. Se pueden insertar fechas o instantes explícitos por SQL sin cierre automático; mantener restricciones. Al importar gasolineras, usar `SET LOCAL capecomsil.carga_historica = 'on'` dentro de la transacción para omitir inicialización automática de modalidad; crear las modalidades históricas necesarias. Este modo no es un bypass general de restricciones ni un parámetro de API. Una gasolinera ordinaria recibe modalidad POR_TERMINAL.

### Archivos y corrección de paso 1

- `database/schema.sql` actualizado, `database/migrations/055_vigencias_instante.sql`, posterior a 054, `server/scripts/aplicar-vigencias-instante.js`, `database/tests/055_vigencias_instante.test.sql`.
- Paquete entregado: `capecomsil_paso1_vigencias_corregido.zip`; corrección independiente `corregir_vigencia_055.sql`.
- El test inicial falló con SQLSTATE 22004: FOREACH no admite array nulo cuando el trigger global no recibe argumentos. Corrección: `FOREACH clave IN ARRAY COALESCE(TG_ARGV, ARRAY[]::TEXT[]) LOOP`. Confirmar que el esquema y función instalados contienen la corrección. El usuario reportó ROLLBACK al repetir el test; es el final previsto para revertir filas de ensayo (las secuencias pueden avanzar). No reaplicar 055 sobre una base donde ya existe.

## 3. Backend del paso 2

Paquete entregado: `capecomsil_paso2_backend.zip` (solo archivos modificados/nuevos). Incluye modelos, servicios, validadores, errores, `server/src/utils/vigencias.js` y dos tests. Revisar el código local y `README-paso2.md` si está disponible.

### API y mutaciones

- POST: no requiere fechas; crea una fila nueva y el trigger cierra la anterior del mismo ámbito. Los campos de calendario antiguos se descartan; los instantes enviados por cliente no llegan a SQL (validadores estrictos los rechazan).
- GET: incluye fechas de calendario y `vigente_desde`/`vigente_hasta` como texto de hora civil de Ecuador. No convertir indiscriminadamente a Date UTC o perder microsegundos en comparaciones de backend.
- PUT: sustituye una configuración vigente creando otra fila con **nuevo ID**. No modifica importes ni referencias históricas. No permite cambiar el ámbito; para otro grupo se registra una configuración propia. Una fila cerrada devuelve 409.
- DELETE: finaliza la vigencia, no elimina físicamente. Si ya está cerrada devuelve 409. Los controles históricos pueden impedir el cierre.
- Tarifas: alta inactiva no admitida; PUT `estado:false` cierra la vigente y conserva el estado histórico de la fila. Una tarifa histórica puede mantener `estado=true`. Reactivar implica nueva vigencia. Modalidades: cada cambio válido crea un nuevo período.

### Viajes y costos diarios

`viaje.fecha_inicio` es DATE en el esquema actual. `instante_configuracion` es un TIMESTAMP de selección de configuraciones, **no** hora real de conducción. Se calcula una sola vez tras el bloqueo transaccional mediante `instante_para_fecha`: para hoy se usa instante de registro; para otra fecha, último microsegundo del día operativo (convención existente). Se utiliza para modalidad, tarifa, capacidad, peajes y combustible. Se conserva al editar sin cambio de fecha. Viajes anteriores a 055 pueden tener NULL; mantener referencias originales y aplicar reglas de intersección/selección de 055 cuando se añadan referencias. No inventar horas históricas. Cambio de fecha obtiene nueva referencia; cambio de vehículo exige reevaluar capacidad; corrección de recorrido conserva peajes de tramos no modificados y usa configuración de combustible original si conserva fecha.

Viáticos y remuneraciones son por chofer y día. **Regla confirmada:** si ya existe el costo diario, un cambio de configuración intradía no modifica su referencia ni importe ni genera otro registro diario. El reparto entre viajes puede variar conforme a las reglas existentes, sin sustituir el importe diario. Si todavía no existe costo diario, `instante_costo_diario(chofer, fecha)` utiliza la referencia más temprana disponible de viajes registrados o la referencia del día. La función SQL de remuneración y el servicio de viáticos conservan la configuración original. No alterar resoluciones existentes al recalcular sin verificar invariantes.

### Pruebas ya ejecutadas por el usuario

Desde `server/`:

```powershell
node --test test/vigencias-instante-unit.test.js
# tests 19, pass 19, fail 0, skipped 0
node --test test/vigencias-instante.integration.test.js
# Conectado a PostgreSQL; tests 1, pass 1, fail 0, skipped 0
```

Unitarias: altas de las siete configuraciones, descarte de fechas históricas, selección por intervalo, edición/cierre, precisión y conservación de viático diario. Integración: altas intradía, costos diarios y tarifas por instante. Ejecutar integración únicamente apuntando a ensayo; crea y elimina un esquema independiente.

## 4. Paso 3: adaptar frontend (tarea inmediata)

Inspeccionar el `client/` real, localizar formularios, columnas, servicios API y acciones de los siete módulos, incluidas modalidades y peajes que ya tenían vigencia por instante. No reemplazar el cliente entero ni modificar importación en esta etapa.

Criterios de aceptación:

1. Retirar fechas editables de inicio/fin de altas y ediciones ordinarias; no enviarlas en payloads. Mantener fechas en detalle, tablas y filtros cuando proceda. Mostrar fecha y hora de Ecuador de forma consistente, sin desplazamiento por zona horaria del navegador.
2. Mostrar vigencia temporal mediante `vigente_desde`/`vigente_hasta`, no únicamente `estado` ni DATE. Distinguir vigente, finalizada y futura si existen datos históricos/programados. En un intervalo, inicio incluido y fin excluido. No tratar todo fin NULL como vigente si el inicio es futuro.
3. Edición solo para configuración vigente y ámbito inmutable; explicar que guardar crea una nueva versión y finaliza la anterior. Refrescar datos desde servidor tras POST/PUT/DELETE, sin asumir que PUT devuelve el ID original. Selecciones, detalle, filtros y paginación deben quedar coherentes.
4. Cambiar eliminar por finalizar vigencia; usar mensajes y acción/icono apropiados, no prometer borrado. Mantener permisos y acciones deshabilitadas según el patrón del sistema. Las filas históricas deben ser consultables, no modificables; tratar 409 adecuadamente. Una eventual discrepancia entre la indicación de ocultar acciones históricas en README-paso2 y el patrón existente de acciones visibles deshabilitadas debe resolverse preservando la convención de interfaz del proyecto y sin habilitar operaciones inválidas.
5. Reutilizar componentes, estilos y utilidades; comprobar responsive y accesibilidad. Revisar campos de modalidad/tarifas en formularios de gasolinera y cualquier consumidor de fechas de vigencia. Mantener el comportamiento de otros módulos.
6. Ejecutar los scripts de build/lint/test disponibles en `client/package.json`; documentar resultados. Comprobar al menos alta y edición intradía, cierre, lectura histórica, errores de permisos/409 y refresco de lista, idealmente contra backend de ensayo. No declarar validación visual o end-to-end si no se ejecutó.

Texto de ayuda propuesto: «La nueva configuración entrará en vigencia inmediatamente y finalizará la configuración anterior». Para finalizar manualmente, advertir que deja de estar disponible para nuevos registros que requieran esa configuración hasta que se cree una nueva.

## 5. Paso 4: validación integral

Revisar y adaptar pruebas anteriores que asumían fechas retroactivas desde API o segundo POST con 409. No eliminar aserciones útiles: actualizar fixtures históricos mediante SQL explícito y comprobar la nueva regla. Archivos identificados: `costos-horarios.test.js`, `tarifas-capacidad.test.js`, `tarifas-api.test.js`, `remuneraciones-diarias.test.js`, `gastos-abastecimientos.test.js`, `trayectos-peajes.test.js` (método que ahora espera instante). Verificar nombres reales.

Ejecutar suite completa en ensayo; validar concurrencia, cierres con historial, viajes retroactivos/futuros, cambios de fecha/vehículo/recorrido, anulación, costos resueltos y no resueltos, preservación de importes diarios, exactitud de tarifas y peajes. Probar instalación nueva y actualización incremental si procede. No desplegar hasta superar validación y revisar fallos.

## 6. Paso 5: migración histórica — reglas aprobadas

El nuevo sistema distingue costos estimados generados automáticamente y costos reales resueltos. No usar el módulo de gastos adicionales como destino indiscriminado de desembolsos. Internamente `gasto` sigue participando en procesos de costos; verificar esquema y servicios actuales, no confundir tabla con módulo. La resolución manual actual corresponde a peajes y viáticos; combustible, remuneraciones y mantenimiento siguen sus mecanismos propios.

| Concepto Excel | Destino acordado |
|---|---|
| VIATICO, COMIDA | Viático del chofer; COMIDA es viático, no concepto independiente |
| PEAJE | Resolución de costo operativo del viaje |
| DIESEL | Combustible histórico; no inventar abastecimiento físico |
| ARREGLO, VULCANIZADORA | Mantenimiento correctivo del vehículo |
| MULTAS | Gasto adicional según clasificación acordada |
| COMPRA, otros | Revisar individualmente según concepto; oficina/agua son gastos adicionales |

Decisiones expresamente confirmadas:
- Los comprobantes de peajes/viáticos se registran como documentos históricos bajo proveedor genérico **Mechita**. Identificar documentos como históricos, sin afirmar que son facturas fiscales verificadas; no inventar RUC, impuestos u otros datos. Revisar restricciones de factura y detalle, y distinguir pago demostrado de mera emisión. Conservar comprobantes originales y evitar colisiones de numeración; si se necesita una clave sintética, documentarla y conservar el número de origen.
- Si un desembolso de peajes cubre varios viajes, distribuir su importe real proporcionalmente al peaje estimado de cada viaje. Redondear a centavos con asignación determinista del residuo para conservar exactamente el total. Si no hay viajes identificables o la suma de estimaciones es cero, enviar a conciliación; no duplicar ni marcar arbitrariamente como sin costo.
- Convertir arreglos y vulcanizadoras en mantenimiento correctivo asociado al vehículo. No inventar fechas/horas, materiales, cantidades o movimientos de inventario; revisar casos que no cumplen los datos mínimos del modelo.
- Conciliar comida con otros viáticos del mismo chofer/día; evitar duplicidades, no sustituir el estimado por el real. Agrupar documentos según relaciones admitidas por el esquema y servicio.
- Combustible: conservar desembolso histórico sin crear cargas físicas si faltan odómetro, galones, precio, tanque lleno u otros datos necesarios. Revisar mecanismo real de registro histórico en código actualizado.
- Nunca convertir ausencia de comprobante en «sin costo» sin evidencia. Casos sin asociación suficiente deben conservarse en un reporte de incidencias y no desaparecer del total conciliado.

### Datos de referencia de la revisión anterior (revalidar con Excel y scripts)

La revisión previa del chat reportó 88 desembolsos por $7.283,71, de los cuales $4.679,62 correspondían a combustible. Se reportaron 40 registros combinados de viáticos/peajes, 29 diésel, 6 arreglos, 3 vulcanizadoras, 3 compras, 3 multas y 4 otros. Estos son controles de referencia, no sustituyen una nueva auditoría. El comprobante 1627 (GASTO MECHITA fila 5, AREVALO, RAB3947, 02/01/2026) fue descrito con $54: $24 de viáticos (2 días de $12) y $30 de peajes; candidatos TRANS filas 14,15,22,23,24. El comprobante 1626 de ESPINOZA fue señalado como caso sin filas TRANS asociadas. Verificar antes de importar; no asumir que los candidatos son definitivos.

### Scripts existentes

En `server/scripts/`: `preparar-importacion-enero.py`, `conciliar-enero.py`, `auditar-enero.py`, `importar-enero.js`, `liquidaciones-enero.js`, `promover-enero.js`, documentación `.md`. Revisar todos los supuestos, SQL, tablas, restricciones, vigencias, modalidades, capacidad, referencias, costos diarios, resolución, facturas, pagos y conciliación. Se propuso separar lógica compleja en `costos-operativos-enero.js`, pero no es requisito si existe mejor estructura. No se ha modificado todavía el importador por estas decisiones.

La revisión previa detectó ausencia de `costo_resolucion` en el importador anterior. Verificar relaciones y reglas exactas en esquema y servicios vigentes (`costos_operativos.service.js` o nombre real) antes de insertar. Mantener vínculo de origen a factura/detalle/gasto/resolución y pago solo si corresponde. Evitar que un documento agrupado se multiplique por cada costo. Revisar también las liquidaciones aunque inicialmente no se detectaran cambios necesarios.

## 7. Paso 6: ensayo y conciliación

Usar copia/entorno de ensayo explícito, con esquema actualizado y respaldo. Preparar datos, auditar incidencias, importar transaccionalmente y comparar totales del Excel con los importados (incluidos casos pendientes de conciliación), por comprobante, concepto, vehículo, chofer y día cuando aplique. Validar referencias, ausencia de duplicados, importes estimados/reales, facturas/pagos, liquidaciones, viajes, tarifas y mantenimiento. Verificar comportamiento de reejecución/idempotencia según diseño real del importador. Documentar exclusiones y sus motivos. No promover a producción sin aprobación expresa del usuario.

## 8. Instrucción de continuidad para Codex

Comenzar por el paso 3. Leer AGENTS.md, contrastar este documento con el repositorio y los resultados de pruebas disponibles. Implementar solo frontend de vigencias en esta etapa, ejecutar validaciones pertinentes y entregar resumen de archivos cambiados, pruebas, decisiones y pendientes. No avanzar automáticamente a migración histórica ni producción.
