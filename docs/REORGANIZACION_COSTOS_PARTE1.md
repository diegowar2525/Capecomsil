# Capecomsil — reorganización de Costos operativos, paso 1

Copia las carpetas client y server sobre la raíz del proyecto, conservando sus rutas.
No requiere migración SQL ni nuevas dependencias.

- Reutiliza Listado, DataTable (indirectamente), CatalogoFiltros, CatalogoPaginacion,
  useCatalogoFiltros, CatalogoModal y RowActions.
- Columnas operativas: fecha, concepto, vehículo, chofer, estimado, real, situación y acciones.
- Mantiene filtros en servidor y búsqueda, ordenación por fecha y paginación en cliente.
- Por defecto muestra pendientes de resolver (los enlaces de resumen conservan su período).
  La acción de pendientes anteriores permite revisar períodos pasados.
- Selección por página o individual, acumulable entre páginas, máximo 10; cambia de filtro
  o búsqueda y se descarta la selección. El servidor también rechaza más de 10.
- Se retiran los totales, comparación de combustible y PDF de la pantalla operativa;
  sus componentes y datos se conservan para los pasos 2 y 3 (aún no disponibles como nuevas consultas).
- No modifica esquema, permisos, cálculo de costos ni resolución individual.

## Pruebas
Desde client:
```powershell
node --test test/catalogo-filtros.test.js test/costos-operativos.test.js
npm run build
```
Las 13 pruebas unitarias anteriores pasaron en el entorno de revisión. Validar además
en navegador los filtros, paginación de 10/25/50, selección de 10, apertura del detalle,
factura, reapertura y resolución. Reiniciar backend para aplicar el nuevo límite.

No se modifica el proyecto original ni se incluyen node_modules o credenciales.
