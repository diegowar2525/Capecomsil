# Despliegue en Render

[render.yaml](../render.yaml) configura un único servicio web de Node.js. Express sirve el frontend compilado en `/` y la API en `/api` bajo el mismo origen HTTPS. Render comprueba el arranque con `/api/health`. La publicación de versiones se hace manualmente desde el panel.

## Restaurar la base y publicar

1. Crear una instancia vacía de Render Postgres 18 en la misma región que el servicio web. La copia verificada de `capecomsil_ensayo_enero_abril_mi_revision` incluye el esquema hasta 090 y los datos. Evitar repetir migraciones o semillas. Proteger la copia fuera de Git, ya que contiene datos privados y hashes de contraseñas. Antes del corte, revisar los viajes de diciembre 3181 y 3182 y comprobar si hubo cambios locales. Si se genera otra copia, excluir los datos de `sesion`, `usuario_invitacion` y `usuario_recuperacion`, probar la restauración y renovar la ruta y el hash. [Crear Render Postgres](https://render.com/docs/postgresql-creating-connecting)
2. Usar la URL **externa** de la instancia nueva para restaurar el archivo en la base vacía. Usar el ejecutable pg_restore de PostgreSQL 19 para leer el archivo generado por pg_dump 19.0 (restauración local verificada en PostgreSQL 18.7 con 105 tablas y 11 totales mensuales). Antes de continuar, validar el nombre de destino y exigir TLS para la conexión externa. Cargar el acceso de forma temporal en `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` y un archivo privado indicado por `PGPASSFILE`. [Restaurar una copia en Render](https://render.com/docs/postgresql-backups)

   ```powershell
   $env:PGSSLMODE = "require"
   $copia = ".local-migracion/despliegue-render/capecomsil_2026_090_1798041218540.dump"
   if (!$env:PGHOST -or !$env:PGDATABASE -or !$env:PGUSER -or !$env:PGPASSFILE) { throw "Faltan parámetros de destino" }
   if ((Get-FileHash -Algorithm SHA256 $copia).Hash -ne "E06E20834146D366D7BFA58EB6C58CE2999EB046639952A691609959924C0D5B") { throw "Copia distinta de la verificada" }
   pg_restore --no-password --single-transaction --exit-on-error --no-owner --no-privileges --dbname "$env:PGDATABASE" $copia
   if ($LASTEXITCODE -ne 0) { throw "Falló la restauración" }
   ```

3. Crear el servicio desde el Blueprint y configurar `DATABASE_URL` con la URL **interna** de esa base. Render proporciona `RENDER_EXTERNAL_URL` para las cookies y las URL de imágenes. Para un dominio personalizado, configurar `AUTH_ORIGINS` con los orígenes HTTPS permitidos y `API_PUBLIC_URL` con el origen canónico, sin barra final. [Blueprints](https://render.com/docs/blueprint-spec)
4. Configurar en Render los secretos `GMAIL_FROM`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` y `GMAIL_REFRESH_TOKEN`. El Blueprint genera `AUTH_RECOVERY_SECRET`. Configurar R2 y comprobar la foto de usuario referenciada. La copia conserva dos usuarios y sus referencias de auditoría. Omitir `crear-jefe`. Antes del primer acceso, comprobar que las tres tablas excluidas están vacías. Probar por HTTPS `/api/health`, el rechazo de una sesión anterior, un inicio de sesión nuevo, la recuperación de acceso y los resúmenes de agosto y septiembre.
5. Una vez verificada la copia, activar `REMUNERACIONES_AUTOMATICAS=true` para habilitar el cálculo programado de sueldos.

## Cloudflare R2

En **Environment** del servicio, configurar `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y `R2_BUCKET`. Usar un bucket privado y credenciales de lectura y escritura limitadas a ese bucket. La API sirve los archivos con la autorización existente. El respaldo de PostgreSQL incluye las referencias a imágenes. Los objetos de un bucket de origen se transfieren aparte cuando existan, conservando las claves de objeto. Después de verificar una carga y su lectura, activar `FOTOS_LIMPIEZA_AUTOMATICA=true` si el bucket pertenece a este despliegue. [Credenciales para R2](https://developers.cloudflare.com/r2/api/tokens/)

Si se reutiliza el bucket de otro entorno, mantener desactivada la limpieza programada en Render y evitar la limpieza manual de ese bucket mientras haya referencias compartidas.

## Migraciones posteriores al despliegue inicial

Para la migración 094 de combustible, seguir `docs/IMPLEMENTACION_AJUSTES_COMBUSTIBLE.md` (apartado **Aplicación en producción**) y registrar el resultado según `docs/REGISTRO_MIGRACIONES.md`. Las migraciones SQL no se aplican por el mero hecho de hacer `git push` o desplegar el backend. El despliegue sigue siendo manual y posterior a las verificaciones de CI y de base de datos.
