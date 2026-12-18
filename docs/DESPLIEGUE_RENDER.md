# Despliegue en Render

[render.yaml](../render.yaml) configura un único servicio web de Node.js. Express sirve el frontend compilado en `/` y la API en `/api` bajo el mismo origen HTTPS. Render comprueba el arranque con `/api/health`. La publicación de versiones se hace manualmente desde el panel.

## Restaurar la base y publicar

1. Crear una instancia nueva de Render Postgres 19 en la misma región que el servicio web. La copia está en formato personalizado de PostgreSQL 19 y contiene el esquema y los datos de `capecomsil_ensayo_enero_reimport_final`. Mantener el archivo fuera de Git. [Crear Render Postgres](https://render.com/docs/postgresql-creating-connecting)
2. Usar la URL **externa** de la instancia nueva para restaurar el archivo en la base vacía. Usar PostgreSQL 19, validar el nombre de destino y exigir TLS para la conexión externa. Cargar el acceso de forma temporal en `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` y un archivo privado indicado por `PGPASSFILE`. [Restaurar una copia en Render](https://render.com/docs/postgresql-backups)

   ```powershell
   $env:PGSSLMODE = "require"
   pg_restore --no-password --single-transaction --exit-on-error --no-owner --no-privileges --dbname "$env:PGDATABASE" ".local-migracion/despliegue-render/capecomsil_ensayo_enero_reimport_final.dump"
   ```

3. Crear el servicio desde el Blueprint y configurar `DATABASE_URL` con la URL **interna** de esa base. Render proporciona `RENDER_EXTERNAL_URL` para las cookies y las URL de imágenes. Para un dominio personalizado, configurar `AUTH_ORIGINS` con los orígenes HTTPS permitidos y `API_PUBLIC_URL` con el origen canónico, sin barra final. [Blueprints](https://render.com/docs/blueprint-spec)
4. La copia validada contiene cero usuarios. Desde una terminal privada con acceso a la base restaurada ejecutar `npm --prefix server run crear-jefe` usando su URL en `DATABASE_URL`. Si se ejecuta desde el equipo local, usar la URL externa con TLS. El comando solicita la contraseña de forma interactiva. Comprobar el acceso y un resumen desde la URL HTTPS antes de compartirla.
5. Una vez verificada la copia, activar `REMUNERACIONES_AUTOMATICAS=true` para habilitar el cálculo programado de sueldos.

## Cloudflare R2

En **Environment** del servicio, configurar `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y `R2_BUCKET`. Usar un bucket privado y credenciales de lectura y escritura limitadas a ese bucket. La API sirve los archivos con la autorización existente. El respaldo de PostgreSQL incluye las referencias a imágenes. Los objetos de un bucket de origen se transfieren aparte cuando existan, conservando las claves de objeto. Después de verificar una carga y su lectura, activar `FOTOS_LIMPIEZA_AUTOMATICA=true` si el bucket pertenece a este despliegue. [Credenciales para R2](https://developers.cloudflare.com/r2/api/tokens/)

Si se reutiliza el bucket de otro entorno, mantener desactivada la limpieza programada en Render y evitar la limpieza manual de ese bucket mientras haya referencias compartidas.
