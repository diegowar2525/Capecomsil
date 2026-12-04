# Capecomsil — Paso 3: Consulta de costos operativos consolidada

Aplicar sobre el paso 2. Copiar client sobre la raíz del proyecto.
No se modifican backend, base de datos, permisos, rutas ni pantallas operativas.
Se reutiliza el endpoint GET /api/informes/costos-operativos.

- Filtros: período, vehículo, chofer y concepto.
- Tres tablas: costos por concepto; costos directos por vehículo;
  costos diarios por chofer.
- Sin listado individual, búsqueda, paginación ni modal de impresión.
- Impresión directa de exactamente los mismos indicadores y tablas.
- Los costos diarios no se asignan a placas; el filtro por vehículo
  conserva el alcance original del endpoint y muestra una aclaración.
- Los importes desconocidos aparecen como —; los subtotales parciales
  se identifican con *. Los valores conocidos de cero se conservan.
- La comparación de combustible se implementará en Consulta de combustible.

## Validación
Desde client:
```powershell
node --test test/costos-consolidados.test.js test/costos-operativos.test.js test/consulta-totales.test.js
npm run build
```

11 pruebas unitarias superadas. La compilación completa de Vite y la
impresión visual en navegador deben verificarse localmente; el entorno de
revisión no dispone de sus dependencias nativas.
