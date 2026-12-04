# Noviembre de 2026 — contexto vigente

## Base acumulada corregida — 4 de diciembre de 2026

Enero quedó corregido en el ensayo existente: 135 registrados y 9 anulados, 327 entregas y $6.727,58 de combustible estimado. Dos separaciones confirmadas aplicadas, conciliación e idempotencia verificadas. Ver CONTEXTO_MIGRACION.md para informes y limitaciones. Noviembre continúa pendiente de revisar sus agrupaciones; no se cargó en esta intervención.

Integrado el 3 de diciembre de 2026 desde el contexto aportado por el usuario. Las validaciones de enero se registran como antecedentes confirmados, no como pruebas repetidas en esta sesión. Esta sección sustituye cualquier pendiente incompatible del historial.

## 1. Objetivo

Continuar la migración de noviembre de 2026 utilizando el motor mensual existente y la base de ensayo acumulada de enero reconstruido.

Antes de trabajar, leer:

- `AGENTS.md`
- `docs/CONTEXTO_MIGRACION.md`
- `docs/MIGRACION_NOVIEMBRE_2026.md`
- `docs/RECONSTRUCCION_ENERO.md`
- `docs/RECALCULO_COMBUSTIBLE.md`
- `server/scripts/migracion/README.md`

Las decisiones de este contexto prevalecen sobre cualquier información anterior incompatible.

## 2. Reconstrucción de enero completada

Se identificó que el importador anterior creaba un viaje por cada fila del Excel, en lugar de agrupar las entregas de un mismo viaje físico.

También dependía del kilometraje prorrateado del Excel para generar el combustible, lo que dejaba 88 viajes registrados sin estimación.

Se implementó una reconstrucción de viajes y recorridos basada en las reglas aprobadas por el usuario.

### Resultados validados

| Concepto | Anterior | Reconstruido |
|---|---:|---:|
| Viajes registrados | 318 | 133 |
| Viajes anulados | 9 | 9 |
| Total de viajes | 327 | 142 |
| Detalles de entrega | 327 | 327 |

- Galones de viajes registrados: 1.085.000.
- Ingresos por transporte: $25.592,00.
- Desembolsos históricos conciliados: $7.085,71.
- Incidencias de costos: 0.
- Combustible estimado: $6.724,89.
- Compras históricas de combustible: $4.679,62.
- Reejecución sin nuevas inserciones: confirmada.
- Los nueve viajes anulados de Santa Martha conservan sus costos, sin estimación de combustible.
- Se comprobó visualmente el resultado en el frontend.

Base de ensayo validada:

`capecomsil_ensayo_enero_reconstruido`

Utilizarla como base acumulada para noviembre. No reconstruir nuevamente enero ni eliminar la base original.

## 3. Archivos implementados

### Reconstrucción de viajes

- `server/scripts/migracion/comun/agrupar-entregas.js`
- `server/scripts/migracion/perfiles/enero-2026/recorridos-confirmados.js`
- `server/scripts/migracion/perfiles/enero-2026/importar-enero.js`
- `server/scripts/migracion/perfiles/enero-2026/costos-operativos-enero.js`
- `server/test/agrupar-entregas.test.js`
- `docs/RECONSTRUCCION_ENERO.md`

Se incorporó la opción `--reconstruir` al importador de enero.

Las cuatro pruebas unitarias pasaron correctamente. La importación en PostgreSQL de ensayo fue satisfactoria.

El informe nuevo se denomina `RESULTADO_RECONSTRUCCION.json`.

### Herramienta administrativa de recálculo

- `server/scripts/recalcular-combustible.js`
- `server/scripts/migracion/comun/recalculo-combustible.js`
- `server/test/recalculo-combustible.test.js`
- `docs/RECALCULO_COMBUSTIBLE.md`

La herramienta:

- Recupera estimaciones de combustible faltantes.
- Utiliza los kilómetros históricos de `tramo_viaje`.
- Utiliza la configuración histórica de combustible.
- Reutiliza `createCombustible()` del modelo existente.
- Valida recorridos y entregas.
- Conserva costos previamente generados.
- Excluye viajes anulados.
- Simula por defecto.
- Exige la huella del plan revisado para aplicar cambios.
- Ejecuta las inserciones transaccionalmente.

Las cinco pruebas unitarias fueron aprobadas. Comprobar su integración PostgreSQL si todavía no se ha realizado.

No requiere modificaciones del esquema.

## 4. Reglas permanentes de agrupación

El usuario confirmó agrupar entregas por:

- Fecha.
- Vehículo.
- Chofer.
- Terminal de carga.
- Estado del viaje.
- Orden de las filas de origen.

Agrupar hasta completar la capacidad de transporte del vehículo. Si la siguiente entrega supera la capacidad disponible, iniciar un nuevo viaje.

Conservar individualmente los detalles de entrega y sus referencias al Excel.

Construir los tramos siguiendo el orden de los destinos, incluyendo el retorno al terminal según la reconstrucción histórica aprobada.

El combustible se calcula desde los kilómetros de los tramos, no desde las fórmulas de kilometraje prorrateado del Excel.

Los peajes corresponden al recorrido físico. Los viáticos y las remuneraciones conservan su naturaleza diaria por chofer, evitando duplicidades.

## 5. Capacidades de los vehículos

El usuario confirmó las siguientes capacidades del tanque de combustible propio:

| Placa | Transporte (gal) | Tanque propio (gal) |
|---|---:|---:|
| AAJ0810 | 10000 | 120 |
| GQL0920 | 10000 | 105 |
| GBN8495 | 6000 | 150 |
| JAA2001 | 10000 | 150 |
| GNE0711 | 6000 | 50 |
| RAB3947 | 10000 | 150 |
| GKT0802 | 10000 | 150 |
| PCO0466 | 10000 | 150 |

Registrar `capacidad_combustible` independientemente de `capacidad_transporte`.

La capacidad del tanque propio no limita el consumo acumulado de un viaje, pues podrían existir abastecimientos durante el recorrido.

No inventar saldo inicial de combustible. El aviso «Sin saldo inicial» es esperado y no impide calcular costos operativos.

Los desembolsos históricos de combustible no equivalen a abastecimientos físicos documentados.

## 6. Trayectos entre gasolineras confirmados

Todos los siguientes trayectos son bidireccionales, sin peajes y con igual distancia en ambos sentidos.

| Origen | Destino | Distancia por sentido (km) |
|---|---|---:|
| 2JIPIJAPA | 3JIPIJAPA | 0.5 |
| 1PETRILLO | 2PETRILLO | 0.1 |
| MECHITA | ROCIO | 0.5 |
| MECHITA | KM. 48 | 64 |
| MECHITA | SAN JACINTO | 8.5 |
| ROCIO | KM. 48 | 75 |
| ROCIO | SAN JACINTO | 3.6 |
| SAN JACINTO | KM. 48 | 30 |
| KM. 48 | RIO VERDE | 3.2 |

Ya se incorporaron al proceso de reconstrucción de enero. Reutilizarlos en noviembre.

No duplicar los trayectos existentes en el catálogo.

## 7. Migración de noviembre: estado y decisiones

Fuente:

`.local-migracion/2026/11/fuentes/NOVIEMBRE-2026.xlsm`

El libro original debe conservarse sin modificación.

La extracción está disponible en:

`.local-migracion/2026/11/paquetes/extraccion-6872ee8c182c/`

### Exclusiones y equivalencias

Excluir las 15 filas correspondientes a CARRO APARTE. Conservar evidencia y totales.

Equivalencias confirmadas:

- PETRILLO1 → 1PETRILLO.
- PERIMORTAL → PERIMETRAL.
- GUAYACAN → GUAYACANES.
- GRANDCENTRAL → CENTRAL.

### Totales de transporte

- Filas originales: 346.
- Filas excluidas: 15.
- Filas incluidas: 331.
- Galones incluidos: 1.367.000.
- Transporte original: $33.775,00.
- Corrección confirmada de CENTRAL: +$500,00.
- Transporte esperado corregido: $34.275,00.

Las 331 filas representan detalles de entrega, no viajes físicos independientes.

## 8. Gasolineras y empresas nuevas confirmadas

| Gasolinera | Empresa | RUC |
|---|---|---|
| BALOSA | ALVAMEN S.A. | 0791840533001 |
| GUAYACANES | RENTFUEL S.A. | 0993410633001 |
| PASAJE | Sindicato de Choferes de Pasaje | 0790046439001 |
| PERIMETRAL | MAXFUEL S.A.S. | 0993385138001 |
| TEJACOM | TEJACOMGAS CÍA. LTDA. | 1891792014001 |
| CENTRAL | SIN NOMBRE — CENTRAL | NULL |

MAXFUEL S.A.S. ya existe. Reutilizar su identidad mediante RUC, no crear otra empresa por la variante MAXIFUEL del Excel.

PASAJE es agente de retención según el Excel. BALOSA, GUAYACANES, PERIMETRAL y TEJACOM no lo son.

CENTRAL es una gasolinera ubicada en Pasaje, El Oro, distinta de PASAJE. Su razón social y RUC son desconocidos. No inventar un RUC ni datos fiscales.

## 9. Nuevos trayectos y tarifas de noviembre

Las siguientes combinaciones fueron confirmadas por el usuario.

Las distancias de esta tabla corresponden al recorrido completo de ida y vuelta.

| Gasolinera | Terminal | km totales | Tarifa/galón |
|---|---|---:|---:|
| BALOSA | LA TRONCAL | 155 | 0.05 |
| CENTRAL | LA TRONCAL | 144 | 0.05 |
| PASAJE | LA TRONCAL | 148 | 0.05 |
| PASAJE | PASCUALES | 200 | 0.07 |
| PERIMETRAL | PASCUALES | 32 | 0.018 |
| GUAYACANES | PASCUALES | 33 | 0.018 |
| TEJACOM | LA TRONCAL | 75 | 0.023 |
| CECILIA | LA TRONCAL | 22 | 0.018 |
| BBHY SILVAN 1 | PASCUALES | 210 | 0.0395 |
| RIO VERDE | PASCUALES | 210 | 0.033 |
| ROCIO | PASCUALES | 210 | 0.0385 |

Dividir las distancias entre ida y regreso conforme al modelo direccional del sistema.

CENTRAL también tiene tarifa de $0,07 desde Pascuales, pero su distancia y peajes desde ese terminal no están confirmados. No hay entregas de noviembre que requieran ese recorrido.

### Corrección de CENTRAL

Las filas 164 y 165 de TRANSP corresponden a un viaje de GQL0920, conducido por ESPINOZA, el 14 de noviembre.

Cada fila contiene 5.000 galones. Los valores de transporte originales eran cero porque faltaba información en DATOS.

Corregir cada entrega a $250, con tarifa de $0,05 por galón. Total del viaje: $500.

Conservar los valores originales como evidencia de la corrección.

## 10. Configuraciones de peajes y viáticos

Regla confirmada: cuando la columna combinada de peajes y viáticos del Excel sea positiva, restar $12 para obtener el importe de peajes. Si es cero, no generar peajes negativos.

| Gasolinera | Terminal | Peajes totales |
|---|---|---:|
| BABA SILVAN 2 | LA TRONCAL | 12 |
| BBHY SILVAN 1 | LA TRONCAL | 12 |
| BBHY SILVAN 1 | PASCUALES | 24 |
| BALOSA | LA TRONCAL | 0 |
| RIO VERDE | PASCUALES | 12 |
| ROCIO | PASCUALES | 12 |
| CENTRAL | LA TRONCAL | 18 |
| PASAJE | LA TRONCAL | 18 |
| PASAJE | PASCUALES | 30 |

CENTRAL desde La Troncal: tres peajes de $6.

PASAJE desde La Troncal: tres peajes de $6.

PASAJE desde Pascuales: cinco peajes de $6.

Separar el importe real correspondiente a cada dirección según evidencia o decisión explícita. No duplicar el total de peajes en ambos sentidos.

Configuraciones históricas de referencia para noviembre:

- Viático diario: $12.
- Remuneración diaria de referencia: $34,51.
- Precio del galón de diésel: $3,05.
- Consumo: 0,143 gal/km.

Comprobar las vigencias existentes antes de insertar configuraciones. Mantener intervalos semiabiertos y evitar solapamientos.

## 11. Incidencia de capacidad resuelta

RAB3947, AREVALO, 2 de noviembre:

- Fila 8: BBHY SILVAN 1, diésel, 6.000 galones.
- Fila 9: BBHY SILVAN 1, extra, 7.000 galones.

El usuario confirmó que corresponden a dos viajes independientes.

Cada viaje tiene un recorrido de 220 km. Mantener un único viático y remuneración diaria por chofer, conforme a las reglas existentes.

## 12. Siguientes tareas

1. Actualizar los documentos de contexto y las decisiones de noviembre con toda la información confirmada anteriormente.
2. Utilizar el agrupador reutilizable para reconstruir los viajes de noviembre.
3. Detectar trayectos adicionales entre destinos, agrupaciones ambiguas o datos insuficientes.
4. Preparar las altas de catálogos y configuraciones históricas faltantes.
5. Conciliar GASTO MECHITA, peajes, viáticos, combustible, mantenimiento y gastos adicionales.
6. Conciliar liquidaciones, facturas de clientes, facturas de proveedores y pagos.
7. Revisar dependencias financieras con meses anteriores; no inventar facturas ni saldos iniciales.
8. Completar el manifiesto mensual y sus controles económicos independientes.
9. Ejecutar la simulación e importación mensual en ensayo acumulado.
10. Repetir la importación para verificar idempotencia.
11. Comprobar que los registros de enero permanecen intactos.
12. Actualizar los informes y la documentación de continuidad.

No promover la base de ensayo a producción automáticamente.

El motor mensual ya genera costos mediante los servicios operativos. Reutilizarlo y mantener aisladas las decisiones particulares de cada período. No copiar el importador de enero para crear uno independiente de noviembre.

---

## Historial de preparación anterior (sustituido donde resulte incompatible)

# Noviembre de 2026 — preparación y decisiones

## Fuente y estado

Libro recibido el 3 de diciembre de 2026: `NOVIEMBRE-2026.xlsm`.
SHA-256: `6872ee8c182c` (prefijo; huella completa en el manifiesto y la extracción).

Carpeta: `.local-migracion/2026/11/`. Original archivado en `fuentes/`, evidencia en `paquetes/extraccion-6872ee8c182c/`, decisiones en `decisiones.json`. El manifiesto está en **BORRADOR**. No se ha ejecutado la importación real de noviembre.

El libro tiene 15 hojas. El detalle de transporte se llama `TRANSP`, no `TRANS`; los registros financieros incluyen años y meses anteriores. La extracción no ejecutó macros, no recalculó fórmulas ni guardó el XLSM. Conserva valores tipados y fórmulas guardadas, además de los errores Excel para posterior revisión de su relevancia.

## Decisiones confirmadas por el usuario

- Excluir las filas cuyo chofer y placa son `CARRO APARTE`; no crear chofer ni placa ficticia. Conservar evidencia y totales excluidos.
- `PETRILLO1` equivale a `1PETRILLO`.
- `PERIMORTAL` equivale a `PERIMETRAL`.
- `GUAYACAN` equivale a `GUAYACANES`. El origen observado contiene un espacio final, preservado en la evidencia.

Filas excluidas de TRANSP: 12, 20, 21, 61, 62, 63, 79, 80, 86, 90, 135, 136, 137, 150 y 151. Las equivalencias confirmadas aparecen en estas filas excluidas; conservarlas como decisión de identidad no reincorpora esas filas.

| Transporte fuente | Registros | Galones | Importe |
|---|---:|---:|---:|
| Original | 346 | 1.431.000 | $33.775,00 |
| Excluido CARRO APARTE | 15 | 64.000 | $0,00 |
| Incluido para revisión | 331 | 1.367.000 | $33.775,00 |

Estos son registros fuente y sus importes guardados, no viajes ya importados ni una conciliación completa de costos, facturas o pagos.

## Catálogos consultados en solo lectura

Exportación: `.local-migracion/catalogos/revision-2026-12-03.json`. Comparación: `COMPARACION_CATALOGOS.json` dentro de la extracción.

- Las seis placas incluidas y los seis nombres de chofer tienen una coincidencia única en la base configurada.
- También coinciden los tres productos y los terminales, normalizando únicamente espacios y mayúsculas para proponer correspondencias.
- Doce gasolineras tienen coincidencia. No se encontraron por nombre **BALOSA, GRANDCENTRAL, GUAYACANES, PASAJE, PERIMETRAL y TEJACOM**.
- Una coincidencia técnica no marca `confirmado_por`; revisar identidad, capacidad, empresa y recorrido antes de cargar. Una falta por nombre puede corresponder a un alta o a otra equivalencia, no prueba por sí sola que se deba crear una entidad.

## Pendiente para la demostración

1. Confirmar correspondencias y resolver las seis gasolineras, sus empresas y los trayectos aplicables; preparar únicamente altas faltantes verificadas.
2. Revisar tarifas, modalidades, combustible, viáticos, remuneraciones y peajes históricos de noviembre con sus vigencias.
3. Conciliar registros de transporte y estados, desembolsos operativos, gastos adicionales, documentos, liquidaciones y pagos, con atención a antecedentes de otros meses.
4. Completar el paquete normalizado y controles independientes. Mantener en evidencia todo lo excluido o pendiente; no marcar como sin costo la falta de comprobante.
5. Simular e importar dos veces en ensayo acumulado, comparar enero antes/después y revisar la demostración contra esa base. No promover automáticamente a producción.

La reestructuración técnica y las pruebas sintéticas están documentadas en [el procedimiento mensual](../server/scripts/migracion/README.md); no sustituyen estos pasos de conciliación del libro real.


## Avance ejecutado tras integrar el contexto — 3 de diciembre de 2026

Se aplicaron las decisiones a una nueva revisión, conservando la extracción anterior y los originales: `paquetes/revision-contexto-20261203/TRANSPORTE_REVISADO.json`. CENTRAL conserva tarifa e importe originales y registra la corrección explícita a $0,05 y $250 por entrega. Controles ejecutados: 331 entregas, 1.367.000 galones y $34.275,00.

El agrupador reutilizable produce **158 viajes preliminares**; las filas 8 y 9 quedan separadas con 220 km cada una y las filas 164–165 forman un viaje de $500. Resultado: `AGRUPACION_PRELIMINAR.json` en esa revisión. La extracción no contiene estados; estos siguen pendientes de comprobación antes de producir un paquete importable.

Catálogos consultados en solo lectura en `capecomsil_ensayo_enero_reconstruido` (95 referencias). BABA SILVAN 2 coincide normalizando espacios y sus trayectos existen. Faltan distancia y peajes para los siguientes enlaces entre destinos:

- 1PETRILLO → PERIMETRAL (filas: 10, 11; 24, 25; 50, 51; 56, 57; 109, 110; 121, 122, 123, 124; 130, 131; 193, 194; 209, 210; 229, 230; 241, 242; 271, 272; 297, 298).
- 2PETRILLO → PERIMETRAL (filas: 29, 30; 41, 42; 84, 85; 145, 146; 220, 221).
- CECILIA → ROCIO (filas: 125, 126, 127).
- BBHY SILVAN 1 → MECHITA (filas: 160, 161).
- MECHITA → CECILIA (filas: 181, 182).
- SAN JACINTO → CECILIA (filas: 206, 207, 208).
- ROCIO → RIO VERDE (filas: 313, 314).

No se infieren distancias por diferencias entre rutas al terminal. También queda pendiente la distribución direccional de peajes confirmados solo como total, conciliación financiera, vigencias y altas faltantes. El manifiesto continúa BORRADOR; no se insertaron movimientos de noviembre. Pruebas ejecutadas: agrupación 4/4 y recálculo unitario 5/5; integración PostgreSQL del recálculo aún no ejecutada.
