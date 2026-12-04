# Capecomsil — Paso 2: Consulta de costos operativos

Aplicar después del paso 1. Copiar client y server sobre la raíz del proyecto.
No se reemplazan CostosViajePage.jsx, useCatalogoFiltros.js ni catalogoFiltros.js.
No requiere migraciones ni nuevas dependencias. Reiniciar backend.

Nueva pantalla: Consultas e informes / Consulta de costos operativos.
Filtros: fecha desde/hasta, vehículo, chofer, concepto, situación.
Tabla: fecha, concepto, vehículo, chofer, estimado, real, diferencia, situación.
Detalle de solo lectura al pulsar una fila, con estado del viaje e historial.
Totales e impresión para todos los resultados filtrados, no solo la página actual.
Orden inicial por fecha descendente y clave como desempate.
Permisos: informes.consultar y gastos.consultar.
Backend: GET /api/informes/costos-operativos reutiliza filtros y modelo existentes,
sin ejecutar el comparativo de combustible. Conserva las reglas operativas y el
máximo de 10 costos por resolución. No se ha trasladado aún el comparativo (paso 3).

## Validación
Desde client:
```powershell
node --test test/estructura.test.js test/costos-operativos.test.js test/consulta-totales.test.js
npm run build
```
12 pruebas unitarias pasaron durante la revisión; sintaxis JS del backend comprobada.
La compilación JSX completa y la integración con la base de datos deben verificarse
en el proyecto local; el entorno de revisión no dispone de las dependencias nativas de Vite.
