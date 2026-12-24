# Edición y anulación de mediciones de combustible

## Aplicación (solo desarrollo)

1. Mantén una copia de seguridad de `capecomsil_render_local`.
2. Aplica `database/migrations/094_edicion_anulacion_ajustes_combustible.sql` a la **base local**, no a Render:

   ```powershell
   & 'C:\Program Files\PostgreSQL\19\bin\psql.exe' -X -v ON_ERROR_STOP=1 -U postgres -h localhost -d capecomsil_render_local -f '.\database\migrations\094_edicion_anulacion_ajustes_combustible.sql'
   ```

   Ejecutar desde la raíz de Capecomsil.
3. Reinicia el backend y el cliente. Verifica que el `.env` del backend apunte a `capecomsil_render_local`.
4. En Vehículos > Combustible > GQL0920 > Movimientos, pulsa Editar en el ajuste del 24/12/2026; cambia la fecha efectiva a 06/12/2026 y conserva 100 gal. La fecha original de registro se conserva.

## Seguridad y auditoría

- Solo usuarios con `configuraciones.editar` pueden editar/anular.
- La anulación es lógica (`anulado_en`, `anulado_por`); el registro permanece en la tabla, con variación cero, y no contribuye al saldo.
- Cada operación guarda una instantánea de valores anteriores y nuevos en `combustible_ajuste_auditoria`.
- La actualización, auditoría y recálculo se ejecutan en una única transacción con bloqueo.
- Las fechas efectivas se restringen al intervalo entre la apertura del tanque y el día actual en Ecuador.

## Pruebas manuales recomendadas

- Editar 24/12 -> 06/12 (100 gal), comprobar saldo actual y saldo antes de un viaje.
- Anular un ajuste, comprobar que permanece en historial y ya no influye en el saldo.
- Crear dos ajustes el mismo día, editar el primero y comprobar el resultado del segundo.
- Editar el nivel a cero y a capacidad máxima, probar rechazos por superar capacidad.
- Comprobar que un usuario sin `configuraciones.editar` recibe 403.
- Comprobar que `registrado_en` no cambia tras editar.

**Advertencia:** no se ejecutó la migración contra una instancia PostgreSQL ni se realizó el build del frontend en este entorno (dependencias del cliente no incluidas). Validar en la base local antes de desplegar.
