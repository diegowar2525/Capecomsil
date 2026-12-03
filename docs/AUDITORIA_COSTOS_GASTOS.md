# Auditoría y propuesta de refactorización de costos y gastos

Fecha: 2 de diciembre de 2026. Estado: propuesta previa a implementación.

## Alcance y evidencia

Se revisaron el esquema acumulativo hasta 055, servicios, modelos, validadores, rutas, consumidores del cliente, pruebas e importadores. Se consultó `CONTEXTO_MIGRACION.md`. Hay cambios previos sin confirmar en Git; deben conservarse. Esta auditoría no modifica lógica, no conecta a la base ni ejecuta migraciones o pruebas. Los resultados de pruebas anteriores del documento de continuidad no validan esta propuesta. El inventario adjunto permite localizar las referencias textuales; la inspección de dependencias instaladas y la cuantificación de datos históricos forman parte del preflight de migración.

## 1. Diagnóstico e inventario de dependencias

### Persistencia

| Entidad / objeto | Dependencia actual y cambio necesario |
|---|---|
| `gasto` | Mezcla adicionales, peajes, viáticos, combustible y reflejos de mantenimiento. Conservar solo adicionales. Mantener ID, fecha, monto, descripción, comprobante, observación, proveedor/vehículo opcionales e historial de anulación. |
| `costo_resolucion` | FK única `id_gasto`; CHECK exige gasto y factura para importe positivo. Quitar gasto y hacer que el real proceda exclusivamente de esta entidad. Conservar estimado histórico, autor, fecha, índices parciales de resolución vigente y campos de reapertura de 049. |
| `abastecimiento_combustible` | FK obligatoria y única a gasto; allí están monto, proveedor, comprobante y anulación. Trasladar esos atributos. El esquema final usa fecha DATE y ya no tiene precio por galón (045/046); no restaurar campos físicos eliminados. |
| `abastecimiento_factura` | Vínculo uno a uno existente, independiente del gasto: conservar. |
| `mantenimiento` | Ya contiene costo real, factura única opcional, clase, versión y modalidad de pago directo automático. Conservar; no crear otra tabla de costos de taller. |
| `pago_proveedor` | Fuente del pago facturado. Eliminar sus reflejos en gasto, sin duplicar sus filas en la nueva entidad de pagos directos. |
| `factura_proveedor` y detalles | Documentos, saldo previo, pagos, restricciones históricas y anulaciones; mantener separación de deuda y caja. Resoluciones agrupadas comparten factura. |
| `costo_viaje`, `viatico_chofer`, `remuneracion_chofer` | Fuentes de estimación, costos diarios y asignaciones; conservar IDs, configuraciones, vigencias y reparto. No convertir la remuneración devengada en pago. |
| `gasto_clasificado` | Vista utilizada como fuente de reales y de informes. Retirarla después de sustituir consumidores. |
| `combustible_movimiento` | Consulta gasto para filtrar cargas y mostrar comprobante; consultar atributos propios de abastecimiento. No introducir registros económicos históricos como movimientos de galones. |
| `mantenimiento_historial`, `viaje_historial`, `importacion_origen` | Mantener instantáneas y referencias de origen, aunque contengan IDs antiguos dentro de JSON/texto. Agregar correspondencia auditable, no reescribir el pasado. |

### Funciones y triggers SQL afectados

1. `proteger_pago_mantenimiento` / `gasto_mantenimiento_guard`: trasladar validación de importe, fecha, saldo, inmutabilidad y bloqueo al pago directo; la vía facturada sigue protegida por pagos de proveedor.
2. `reflejar_pago_mantenimiento` / `pago_mantenimiento_reflejo`: retirar; consultar el pago original.
3. `importar_pagos_mantenimiento` / `mantenimiento_pagos_iniciales`: retirar; los pagos anteriores de una factura vinculada se consultan sin copiarlos.
4. `proteger_factura_mantenimiento` / `mantenimiento_factura_guard`: sustituir consultas a gasto por pagos directos o pagos de la factura; conservar prohibición de cambio de vía, proveedor/importe y anulación con obligaciones vigentes.
5. `anular_resoluciones_factura` / `factura_resoluciones`: anular resoluciones con motivo/fecha/actor disponibles; dejar de actualizar gasto. Comprobar estado propio del abastecimiento antes de anular factura.
6. Reconstruir `combustible_movimiento`; retirar restricciones, índices y FK de columnas obsoletas de gasto de forma explícita, sin `DROP CASCADE` indiscriminado.
7. Revisar conjuntamente las protecciones de facturas históricas y pagos: `importe_pagado_previo` reduce saldo, pero no constituye un pago del período sin fecha demostrada.

### Backend

Rutas indicadas son relativas a `server/src/`.

| Archivos | Trabajo requerido |
|---|---|
| `services/costos_operativos.service.js` | Eliminar creación de gasto; resolver y reabrir conservando transacción, bloqueo, factura agrupada y pago opcional. Extraer `facturaYPago` a un servicio compartido de documentos para evitar que combustible dependa del servicio de costos. |
| `models/costos_operativos.model.js` | Retirar fallback a gasto y sumar pagos directos especializados; conservar claves de consulta y pendientes anteriores. Separar consumo calculado de adquisiciones de combustible. |
| `services/abastecimientos_combustible.service.js`, `models/abastecimiento_combustible.model.js` | Alta, lectura, filtros, odómetro y anulación sin gasto. Desacoplar validación de referencias de `gastos.service`. |
| `services/control_combustible.service.js`, `models/informe.model.js` | Última carga, intervalos tanque lleno, consumo real y movimientos usan estado de abastecimiento. |
| `services/pagos_mantenimiento.service.js`, `models/pago_mantenimiento.model.js` | Persistir pagos directos en entidad propia; listar pagos facturados desde `pago_proveedor`, incluyendo anulados. Resumen incluye saldo previo cuando corresponda. |
| `services/mantenimiento_facturacion.service.js`, `services/mantenimientos_edicion.service.js`, `services/anulaciones.service.js` | Alta automática, sustitución de pagos al editar y anulación preservan historia en pago directo. No modificar las instantáneas históricas previas. |
| `services/mantenimientos.service.js`, `models/mantenimiento.model.js`, `models/mantenimiento_edicion.model.js` | Revisar respuesta de detalle, versión, modalidad y auditoría contra los nuevos identificadores de pago. |
| `services/gastos.service.js`, `models/gasto.model.js`, `utils/validators/gasto.validators.js` | Solo adicionales, sin escritura ni lectura de operaciones ajenas; eliminar filtros de origen/viaje/viático y guardas que pertenecen a otros módulos. Rechazar campos operativos de entrada explícitamente. |
| `models/viaje.model.js`, `services/viajes_edicion.service.js` | Sustituir `hasGastos` como protección de cambios de vehículo por consulta de resoluciones e historia operativa pertinente. No perder restricciones por vaciar gasto. |
| `models/informe.model.js`, `models/resumen.model.js` | Rehacer agregaciones por entidad y dimensión temporal. Quitar equivalencia entre resolución y desembolso; evitar multiplicaciones al unir documentos y resoluciones. |
| `models/factura_proveedor.model.js`, servicios de facturas/pagos/documentos históricos | Preservar consulta de costos asociados, saldos, parcialidades, anulaciones y límites. Auditar consistencia de importes asignados a documento. |
| `controllers/*`, `routes/gastos.routes.js`, `routes/costos_operativos.routes.js`, rutas de abastecimientos y mantenimiento | Conservar endpoints y permisos salvo cambios de contrato documentados; actualizar IDs/respuestas de pagos. |
| `utils/validators/{gasto,abastecimiento_combustible,pago_mantenimiento,pago_proveedor}.validators.js`, `utils/errors/*` | Rechazar relaciones obsoletas, traducir nuevas restricciones, conservar errores 400/403/409 y límites monetarios. |

Permisos actuales: costos usa `gastos.consultar`, resolución `gastos.crear` + `compras.crear`, pago opcional `pagos_proveedor.crear`, reapertura `gastos.crear`. No cambiar concesiones por el mero cambio de almacenamiento. Pagos directos conservan `mantenimientos.pagar`; corrección/anulación propia debe conservar el control de acceso que antes ejercía `gastos.anular` sobre pagos manuales. El pago automático se sigue corrigiendo desde mantenimiento, con su permiso y versión.

### Cliente y presentación

- `client/src/modules/gastos/`: API usa `adicionales:true`; retirar filtro compensatorio cuando servidor y esquema garanticen exclusividad. Revisar formulario, payload, filtros de origen, columnas y detalle.
- `modules/mantenimiento/`: `mantenimiento.actions.js` usa `id_gasto` como clave de pagos. Usar clave compuesta de tipo e ID, porque pago directo y proveedor pueden compartir número; conservar historial y acciones de corrección.
- `modules/costos-viaje/`: mantener pantalla unificada, selección múltiple, SIN_COSTO, reapertura, documento y permisos. Aclarar pago parcial sin inventar asignación por costo.
- `modules/abastecimientos-combustible/`, `modules/vehiculos/`: mantener contrato físico y visual de anulación y control de combustible.
- `modules/informes/`, `modules/resumen/`, `services/consultas.api.js`: actualizar títulos, exportación, impresión y métricas afectadas; no conservar nombres de desembolso para valores devengados.
- Rutas, sidebar y `routePermissions.js`: conservar navegación y accesos, comprobar que no se expongan costos mediante GET directo de gastos.

### Scripts, semillas y pruebas

- `importar-enero.js`: inserta todas las categorías en gasto, no genera resoluciones, verifica $7.283,71 como suma de gasto y $4.679,62 de combustible. Reescribir destinos, agrupación, trazabilidad y conciliación. Estos importes son referencias anteriores, no totales revalidados en esta auditoría.
- `preparar-importacion-enero.py`, `conciliar-enero.py`, `auditar-enero.py`: revisar clasificación, asociaciones, prorrateo, incidencias y ausencia de datos físicos. `promover-enero.js` depende de la suma global de gasto; actualizar controles antes de permitir usarlo. `liquidaciones-enero.js` requiere regresión por asignación de viajes, aunque no es escritor de gasto identificado.
- `database/seed.sql` y documentación de seed/informes/Excel: generar operaciones con entidades nuevas. No reintroducir arreglos o combustible como adicionales.
- Migraciones relacionadas: 006, 010, 025, 029, 030, 042, 045, 046, 047, 048, 049, 052, 053 y contrato de 055. Conservar archivos históricos; crear nuevas migraciones y actualizar resultado final de `schema.sql` siguiendo su estructura acumulativa.
- Aplicadores de costos, reapertura, combustible y gastos: revisar detección de versión; no reaplicar migraciones antiguas sobre esquema final basándose en columnas retiradas.
- Pruebas directas: `costos-operativos.test.js` exige explícitamente JOIN por `id_gasto` y origen PEAJE (líneas 108–110); sustituir por real en resolución y ausencia de nuevos gastos, sin eliminar validación de importe y anulación.
- Suites backend afectadas: gastos-abastecimientos, gastos-sin-categorias, tipos-gasto-migracion, control-combustible, esquema-planes-abastecimientos, mantenimientos, seguimiento-mantenimiento, pagos_proveedor, informes, resumen, seed-informes, viajes-edicion, permisos-api, validators-boundaries, models-contracts, costos-horarios, servicios-costos-remuneraciones y vigencias. Revisar fixtures y no confundir pruebas de migraciones antiguas con contrato nuevo.
- Suites cliente: costos-operativos, costos.browser, gastos-sin-categorias.browser, gastos-taller.browser, vehiculos-combustible.browser, resumen.browser, columnas-listado y pruebas comunes de permisos/acciones/formularios.

## 2. Esquema resultante propuesto

No se crea una tabla general de costos. La pantalla unificada continúa con consultas `UNION ALL` sobre fuentes especializadas.

| Fuente | Datos y garantías |
|---|---|
| `costo_resolucion` | Mantiene IDs y estimado/real; elimina `id_gasto`. Exactamente un origen: viaje para peaje o viático diario. Una resolución vigente por origen. Real cero requiere motivo no vacío mediante CHECK que no admita NULL; real positivo ordinario requiere factura. Añadir procedencia histórica y metadatos de anulación para migrar evidencia sin inventarla. |
| `costo_resolucion_documento_historico` (solo si hay múltiples comprobantes heredados sin factura) | Evidencia especializada por resolución: clave de origen, importe, fecha, comprobante, proveedor disponible, estado y anulación; no se suma al real además de la resolución. Soporta varias partidas históricas de un mismo costo. No es un canal ordinario de resolución ni equivale automáticamente a factura fiscal. |
| `costo_resolucion_pago_historico` | Solo desembolsos históricos demostrados que no estén representados por `pago_proveedor`; fecha, importe, procedencia única y anulación. Necesario para no declarar pagado cualquier real histórico ni perder pagos de fechas distintas. Si la evidencia permite factura histórica con pago existente, reutilizarla y no crear este registro. |
| `abastecimiento_combustible` | Añadir `monto numeric(14,2)`, proveedor opcional para legados, comprobante, estado y campos de anulación; copiar valores exactos, sin recalcular monto por galones. Conservar fecha/odómetro/galones/tanque lleno y vínculo documental actual. |
| `combustible_desembolso_historico` | Registro exclusivamente económico para diésel sin evidencia de carga física: fecha, monto, vehículo/proveedor disponibles, documento/pago existente si lo hay, procedencia y anulación. No altera existencias, odómetro ni consumo físico. Si tiene pago vinculado, la caja lo cuenta desde pago, no desde ambas fuentes. |
| `pago_mantenimiento_directo` | PK propia, FK mantenimiento, fecha, monto positivo, comprobante, observación, estado, motivo/fecha de anulación y actor cuando conocido. Inmutable salvo anulación; no permite mantenimiento facturado ni sobrepago. Conserva versiones de pagos automáticos sustituidos. |
| `mantenimiento` + `pago_proveedor` | Monto real desde mantenimiento. Pago facturado exclusivamente desde pago proveedor y saldo previo documentado. Ningún trigger crea gasto ni pago directo reflejo. |
| `gasto` | Exclusivamente adicionales. Retirar `origen`, `id_viaje`, `id_viatico_chofer`, `id_mantenimiento`, `id_pago_proveedor` y sus restricciones/índices. Retener vehículo opcional no implica vínculo a viaje. |

Las entidades históricas se crean únicamente cuando el preflight confirma que hacen falta para representar datos existentes/importables. Sus restricciones deben exigir procedencia y prohibir duplicidad con pagos/documentos ya migrados. No tienen CRUD ordinario abierto. Los casos sin asociación suficiente permanecen en un registro de incidencias de importación con evidencia original y total pendiente de clasificar; bloquean el cierre de la migración de filas existentes en gasto.

Trazabilidad técnica: tabla de correspondencias por lote/origen/destino y archivo verificable de filas originales (incluidas anuladas). No es una fuente de informes financieros ni una tabla paralela de costos. Preservar referencias en `importacion_origen` y en snapshots mediante esa correspondencia. Para distribuciones 1:N, guardar importe asignado y verificar suma exacta.

### Contrato financiero

- **Estimado:** costo_viaje y configuraciones/diarios correspondientes; nunca sustituirlo al resolver.
- **Real reconocido:** peajes/viáticos desde resolución vigente, mantenimiento desde su monto. Remuneración automática se identifica como devengada; combustible calculado permanece estimado, no consumo real medido.
- **Adquisición de combustible:** monto de cargas y evidencia económica histórica, por separado del consumo calculado. No sumar adquisición y consumo como si fueran dos costos del mismo combustible.
- **Pendiente de resolver:** ausencia de resolución; no convertir ausencia de documento en SIN_COSTO. Revisar explícitamente el atajo actual que considera real cero cuando estimado es cero.
- **Cuenta pendiente:** factura vigente menos saldo previo y pagos vigentes; mantenimiento directo menos sus pagos. Un costo sin resolver no constituye por sí solo una cuenta por pagar documentada.
- **Desembolso del período:** pagos de proveedor + pagos directos de mantenimiento + adicionales + pagos históricos demostrados no representados en otra fuente, según fecha efectiva. No sumar factura, resolución o copia de pago.
- **Factura agrupada:** calcular saldo una sola vez por factura. La situación de los costos puede indicar que su documento tiene saldo, pero no repetir el saldo completo por cada fila ni asignar pagos parciales arbitrariamente. Mostrar vínculo y saldo documental compartido.
- **Fechas:** separar día operativo, fecha documental, registro de resolución y fecha del pago. Mantener hora civil de Ecuador en vigencias; no fabricar hora histórica.
- **Vehículos:** viático diario multiviaje/multivehículo no se suma entero a cada vehículo. Mantener reparto explícito existente o mostrar importe sin asignar; totales globales siempre por clave única.

## 3. Plan de migración histórica

### A. Preflight de solo lectura

1. Verificar versión instalada, definiciones de funciones/triggers y dependencias reales con catálogos PostgreSQL; detectar diferencias respecto de schema.sql, vistas externas y escritores fuera del repositorio.
2. Obtener respaldo restaurable y ensayar restauración. Fijar conteos, sumas por origen/estado/fecha/documento/vehículo/chofer, hashes de filas y saldos documentales. Revisar importes no positivos, NaN, huérfanos y contradicciones.
3. Clasificar cada gasto mediante relaciones, no solo por texto: resolución existente; carga; pago directo; reflejo de pago proveedor; adicional; operación histórica sin entidad. Múltiples categorías o incongruencias bloquean migración automática.
4. Detectar varios gastos por peaje/viático, resoluciones y gastos de importes diferentes, estados divergentes, facturas compartidas, pagos previos, documentos repetidos y gastos de viajes anulados. No resolver diferencias sumando a ciegas.

### B. Expansión y traslado

Propuesta de numeración: 056 para expansión/traslado y 057 para contracción, comprobando disponibilidad al implementar. Aplicador transaccional con detección explícita de etapas y precondiciones, según convención local; usar el mismo advisory lock `(72631,1)`. No detectar éxito solo porque existe una columna.

| Grupo histórico | Transformación |
|---|---|
| Resolución existente con gasto | Mantener ID, real, estimado y documento; comparar gasto contra resolución, conservar metadatos no representados y correspondencia. Discordancia bloquea; nunca sumar ambos. |
| Peaje/viático sin resolución | Asociar origen probado; agrupar varias partidas del mismo costo, conservar evidencia individual y distinguir pagos. Crear resolución histórica sin atribuir usuario/fecha de creación ficticios. Si no hay estimado histórico recuperable, marcarlo desconocido para legados en vez de inventar cero. Documentos históricos solo con datos acreditados y contrato de 042. |
| Gasto de combustible con carga | Copiar monto, proveedor, comprobante y estado/anulación a carga; mantener IDs y factura/pagos. Copiar también observaciones o descripción que no existan en destino. |
| Combustible sin carga | Trasladar a evidencia económica histórica; nunca fabricar odómetro, galones o tanque lleno. Determinar si existe pago/documento ya contabilizado antes de generar representación de caja. |
| Mantenimiento directo | Crear pago especializado conservando todas las versiones, fechas, importes, observaciones y anulaciones; respetar `pago_directo_automatico`. |
| Reflejo de pago proveedor | Verificar igualdad de ID documental, importe, fecha y estado con original. Conservar correspondencia y metadatos; no crear pago adicional. |
| Adicional verdadero | Mantener fila e ID. Revisar arreglos/vulcanizadoras importados como OPERATIVO; reclasificar solo con evidencia suficiente para mantenimiento. |
| Sin asociación o contradicción | Incidencia explícita y bloqueo de contracción; no borrar, no marcar SIN_COSTO, no esconder en adicionales. |

Migrar también ANULADO/ANULADA; las restricciones de unicidad parcial no deben impedir conservar historia. No resucitar pagos anulados. Mantener permisos y autoría disponible; actor desconocido sigue desconocido.

### C. Cambio de aplicación e informes

Preparar backend, frontend, informes y scripts contra esquema expandido; detener escrituras durante el corte coordinado. No mantener escritura doble ni ejecutar servidores antiguos contra esquema contraído. Si expansión y corte no ocurren en la misma ventana, reconciliar cambios desde la instantánea bajo bloqueo antes del cambio. El advisory lock por sí solo no bloquea SQL externo: la ventana debe impedir esos escritores.

### D. Conciliación y contracción

1. Verificar cobertura del 100% de filas de gasto a conservar o trasladar, incluidas anuladas, sin destino ambiguo. Diferencias cero en importes económicos y evidencia; conteos pueden cambiar por agrupación y reflejos eliminados, con justificación individual.
2. Comparar por separado reales, pagos, saldos y estimados. La suma bruta antigua de gasto NO es un objetivo contable válido por contener reflejos y costos no pagados.
3. Verificar conservación de costo diario, referencias de vigencia, facturas, pagos parciales, saldo previo, historia y galones físicos. Reconciliar antes/después por documento y período, no solo total global.
4. Solo entonces eliminar filas operativas de gasto ya migradas, FK `id_gasto` de resolución/carga, columnas operativas, vista y triggers obsoletos. Retener archivo y mapa de migración verificables. DDL explícito, sin saltarse integridad.
5. Instalar desde schema.sql vacío y migrar copia antigua deben producir estructura y comportamiento equivalentes. Reejecución no puede duplicar datos ni alterar conciliados.

Rollback antes del corte: transacción. Después de contracción: restaurar respaldo y versión compatible de aplicación; no prometer reversión trivial si hay nuevas operaciones. Un rollback con escrituras posteriores requiere conservar y reproducir ese delta. No ejecutar promoción a producción como parte de la auditoría.

### E. Enero de 2026

Actualizar toda la cadena preparar → auditar → conciliar → importar → verificar/promover. VIATICO/COMIDA se consolidan por chofer/día; PEAJE por viaje, con prorrateo por estimación y residuo de centavos determinista; base cero o asociación incierta va a incidencias. ARREGLO/VULCANIZADORA va a mantenimiento correctivo sin inventar materiales. DIESEL sin evidencia física va a registro económico histórico. Adicionales independientes quedan en gasto, sin viaje.

Conservar comprobante original y clave de archivo/hoja/fila, documentos históricos de Mechita conforme a continuidad, sin inventar datos fiscales. Emisión no demuestra pago. Asegurar que un documento agrupado no se multiplique por cada costo; guardar relación de cada importe asignado. Los totales de referencia anteriores deben revalidarse contra fuente y distinguir total importado de pendientes de conciliación. El importador debe rechazar un esquema incompatible y ser idempotente por procedencia.

## 4. Riesgos y controles

| Riesgo | Control |
|---|---|
| Confundir resolución con pago o compra de diésel con consumo | Fuentes separadas, fechas separadas y pruebas de caja/saldo/estimado independientes. |
| Duplicar factura agrupada, reflejo de mantenimiento o pago histórico | Agregar primero por PK de documento/pago; correspondencia única y exclusión de representaciones redundantes. |
| Históricos incompletos o múltiples comprobantes | Evidencia individual, asociación explícita, incidencias bloqueantes; ninguna ficción física o fiscal. |
| Perder anulaciones, reaperturas o historial JSON | Migrar todos los estados, conservar snapshots y mapa de IDs; pruebas de consulta histórica. |
| Eliminar protecciones al retirar gasto | Reubicar guardas de taller, viajes y combustible antes de retirar columnas. |
| Sobrepagos o dobles resoluciones concurrentes | Preservar advisory lock, bloqueos de filas, índices únicos parciales, validación de saldo en BD y orden consistente de bloqueo. |
| Nuevas restricciones que rechazan legados válidos | Preflight clasifica excepciones; origen histórico explícito sin debilitar API ordinaria. |
| Restricción CHECK permite NULL inadvertidamente | Usar NOT NULL y expresiones explícitas; comprobar cero con motivo ausente y datos históricos desconocidos. |
| Clientes o scripts viejos contra esquema nuevo | Corte coordinado, verificación de versión, sin aceptar silenciosamente campos obsoletos. |
| Diferencias entre instalación nueva y migraciones | Dos pruebas independientes y comparación de catálogo final. No editar migraciones antiguas para esconder incompatibilidades. |
| Cambios previos locales | Implementar sobre estado actual conservado; revisar diff por alcance, sin restauraciones masivas. |

## 5. Validación requerida antes de considerar terminada la refactorización

1. Resolver peaje/viático pagado y no pagado, factura agrupada, parcialidades, SIN_COSTO, reapertura, anulación de documento y pagos: real correcto y cero escrituras en gasto.
2. Cargas con/sin factura histórica, alta, odómetro, control físico y anulación: no dependen de gasto; historial económico sin carga no afecta galones.
3. Taller directo automático/manual y facturado: pagos parciales, sobrepago concurrente, edición versionada, sustitución/anulación, factura con pagos previos y saldo inicial; sin reflejos contables.
4. GET/POST/anulación de gastos: solo adicionales; rechazo de peaje, viático y relaciones operativas, incluida llamada directa al API. Permisos equivalentes.
5. Edición/anulación de viaje y cambios intradía: conservar referencias y costos diarios existentes; no perder guardas históricas.
6. Migración con datos representativos de todos los grupos, estados y conflictos; fallo provoca rollback, reejecución no duplica. Instalación limpia y actualización incremental.
7. Informes con fechas de costo y pago diferentes, pago parcial/previo, factura compartida, varios vehículos y documentos anulados: totales sin multiplicación y saldo conciliado.
8. Ensayo del importador de enero, conciliación detallada y reporte de incidencias; sin promoción automática.
9. Ejecutar backend en base desechable mediante `server/scripts/probar-ensayo.js`; suite cliente, build y lint. Pruebas de navegador para costos, gastos, abastecimientos, taller e informes; registrar alcance real y fallos, sin atribuir validaciones no ejecutadas.

Orden de implementación: restricciones y migración expandida → servicios/modelos especializados → informes y API → cliente/permisos → scripts/semillas → ensayo y conciliación → contracción y esquema final. Esta entrega presenta la arquitectura antes de iniciar esos cambios, conforme a la solicitud.
