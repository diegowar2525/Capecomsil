# Registro centralizado de migraciones

## Objetivo

`public.schema_migrations` es un inventario **declarativo**, no un ejecutor de migraciones. No aplica SQL automáticamente ni permite inferir que una migración histórica se ejecutó únicamente porque su número es anterior al último.

## Instalación inicial

Desde la raíz del repositorio, con la conexión a la base **correcta** y TLS configurado, ejecutar `database/migrations/000_registro_migraciones.sql` mediante `psql -X -v ON_ERROR_STOP=1 -f ...`. Este archivo crea solamente la tabla de control; no marca ninguna migración como aplicada. En una base nueva se puede ejecutar después de crear el esquema. No añadir filas históricas sin verificar la estructura y los datos correspondientes.

## Consultar el estado

```sql
SELECT version, archivo, aplicado_en, aplicado_por, observaciones
FROM public.schema_migrations ORDER BY version;
```

La ausencia de una fila **no prueba** que una migración esté pendiente: el registro se incorporó después de varias migraciones. Verificar el esquema y el historial antes de registrar 091, 092 o 093. La presencia de una fila tampoco sustituye las comprobaciones del esquema.

## Registrar una migración comprobada

Tras aplicar y verificar la migración correspondiente, registrar su versión **una sola vez**, con una referencia al respaldo y al commit. Ejemplo para 094:

```sql
INSERT INTO public.schema_migrations (version, archivo, aplicado_por, observaciones)
VALUES (
  94,
  '094_edicion_anulacion_ajustes_combustible.sql',
  current_user,
  'Verificada en producción; respaldo: [archivo]; commit: [hash]'
);
```

Si ya existe la versión, investigar antes de intentar otro INSERT. No usar `ON CONFLICT DO NOTHING` para ocultar una discrepancia. La tabla no almacena secretos ni cadenas de conexión.

## Procedimiento para migraciones futuras

1. Identificar versión, dependencias y esquema esperado.
2. Respaldar y probar en una base aislada compatible con producción.
3. Ejecutar la migración en ventana controlada, detenerse ante errores y validar resultados.
4. Registrar versión, archivo, usuario y referencia del respaldo/commit.
5. Desplegar manualmente el commit validado en CI y comprobar los flujos afectados.

El registro es una medida de trazabilidad; no sustituye respaldos, transacciones, pruebas ni un sistema formal de migraciones.
