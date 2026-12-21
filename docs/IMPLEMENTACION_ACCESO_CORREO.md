# Capecomsil: gestión de usuarios, invitaciones y recuperación

Parche preparado sobre Capecomsil(3).zip. No requiere paquetes nuevos.
Conservar los archivos no incluidos en el ZIP. Revisar los cambios con Git antes de integrarlos.

## 1. Base de datos (antes de arrancar el nuevo backend)

Haz una copia de seguridad de la BD y prueba en una copia de desarrollo.
Ejecuta **solo** database/migrations/080_recuperacion_invitaciones.sql sobre la BD existente
(desde Query Tool de pgAdmin o psql con -v ON_ERROR_STOP=1 -f ...).
La migración es transaccional y aditiva. No vuelve a importar viajes ni elimina cuentas.
Para instalar una BD nueva se actualizó database/schema.sql; no lo ejecutes sobre una existente.
No modifiques schema.historico.sql.

Los correos anteriores quedan con recuperación deshabilitada por seguridad. Inicia sesión como
JEFE, entra a Gestión de usuarios > Usuarios > Editar y autoriza únicamente correos cuya titularidad
hayas comprobado, incluido el del jefe. El usuario no puede activar la recuperación desde Mi perfil.
Un cambio de correo en el perfil propio deshabilita esa autorización. Las invitaciones aceptadas
sí habilitan la recuperación automáticamente porque requieren acceso al correo destinatario.

## 2. Gmail API por HTTPS (OAuth 2.0)

Usar una cuenta de correo dedicada al sistema, no las cuentas personales de los trabajadores.
La aplicación no utiliza SMTP ni contraseñas de aplicación. El frontend nunca recibe secretos.
El correo utiliza el logotipo existente y los colores de la pantalla de bloqueo, con estilos
inline para clientes de correo. No se envían contraseñas.

1. Crea un proyecto en Google Cloud Console y habilita Gmail API.
2. Configura el consentimiento OAuth y un cliente OAuth 2.0. El permiso mínimo utilizado es
   https://www.googleapis.com/auth/gmail.send.
3. Autoriza la cuenta remitente con acceso offline y obtén un refresh token. Puedes utilizar
   OAuth 2.0 Playground (https://developers.google.com/oauthplayground/) con tus propias
   credenciales OAuth y el redirect URI autorizado https://developers.google.com/oauthplayground.
   Selecciona gmail.send, autoriza la cuenta, intercambia el código por tokens y conserva el refresh token.
4. Si el consentimiento está en Testing con audiencia External, los refresh tokens de este
   scope pueden caducar a los siete días. Para un uso permanente configura el estado de publicación
   y los requisitos de consentimiento/verificación de Google según tu tipo de cuenta; para
   Google Workspace, evalúa una aplicación interna. Verifica con una cuenta real de pruebas.
5. En server/.env local (no en Git), o Environment de Render, añade:

```dotenv
GMAIL_FROM=cuenta-remitente@example.com
GMAIL_CLIENT_ID=
GMAIL_CLIENT_SECRET=
GMAIL_REFRESH_TOKEN=
AUTH_RECOVERY_SECRET=
APP_PUBLIC_URL=http://localhost:5173
```

Genera el secreto de recuperación con:
```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```
En Render se puede utilizar RENDER_EXTERNAL_URL sin APP_PUBLIC_URL; para dominio propio,
configura APP_PUBLIC_URL=https://tu-dominio y AUTH_ORIGINS según la guía de despliegue.
No cambies AUTH_RECOVERY_SECRET salvo rotación intencional; invalida códigos pendientes.
GMAIL_FROM debe corresponder a la cuenta autorizada. Los valores vacíos de .env.example
son marcadores, no credenciales reales. render.yaml contiene claves sin valores (sync: false)
y usa generateValue para el secreto. Si ya existe el servicio, configúralas en el panel de Render.

Documentación oficial:
- https://developers.google.com/workspace/gmail/api/guides/sending
- https://developers.google.com/workspace/gmail/api/auth/web-server
- https://developers.google.com/identity/protocols/oauth2
- https://render.com/articles/can-i-send-email-over-smtp-from-render

## 3. Flujos

- Login > ¿Olvidaste tu contraseña? > usuario > código de seis dígitos > nueva contraseña.
  El código vence en 10 minutos; cinco intentos por código. Tres solicitudes por cuenta en 15 minutos,
  diez confirmaciones por cuenta y límites por IP. La petición inicial responde de forma genérica.
  Los códigos se guardan como HMAC y se invalidan si cambia correo, contraseña, rol, estado o nombre
  de usuario. Tras el cambio de contraseña se revocan todas las sesiones y se registra el historial.
- JEFE > Gestión de usuarios > Usuarios: abrir el detalle y el historial desde la fila, editar perfil/rol/correo, habilitar recuperación,
  activar/desactivar, contraseña temporal (alternativa administrativa existente) e historial.
  Se conserva la protección del último jefe activo.
- JEFE > Solicitudes / agregar usuario: detalle desde la fila, correo y rol asignados, envío, reenvío y revocación.
  Reenviar crea un enlace nuevo e invalida el anterior. El enlace dura 48 h y solo admite un registro.
  El invitado escoge nombre, nombre de usuario y contraseña; el correo y rol vienen exclusivamente
  de la invitación. Se guarda solo el hash del token y no se devuelve el token al administrador.
- No hay registro libre. El jefe puede invitar a otro jefe; si la empresa exige que solo existan
  invitaciones de operador, hay que restringir el selector y el servicio.
- Los controles del frontend son de presentación; servidor exige autenticación, CSRF, rol JEFE y
  permisos existentes para todas las rutas administrativas.
- No se añade CSS nuevo: se usan DataTable/Listado, PageHeader, RowActions, Modal, CatalogoForm,
  FormNotice, useCatalogo, useForm y las clases existentes lock-screen / lock-card.

## 4. API

| Método | Ruta | Acceso |
| --- | --- | --- |
| POST | /api/auth/recuperacion/solicitar | Público, CSRF/rate limit |
| POST | /api/auth/recuperacion/confirmar | Público, CSRF/rate limit |
| POST | /api/auth/registro | Público con token válido, CSRF/rate limit |
| GET | /api/invitaciones | JEFE + usuarios.consultar |
| GET | /api/invitaciones/:id | JEFE + usuarios.consultar |
| POST | /api/invitaciones | JEFE + usuarios.crear |
| POST | /api/invitaciones/:id/reenviar | JEFE + usuarios.crear |
| PATCH | /api/invitaciones/:id/revocar | JEFE + usuarios.crear |

La gestión de usuarios utiliza las rutas /api/usuarios existentes; PUT admite ahora
correo_recuperacion_habilitado booleano. Los endpoints existentes de autenticación y roles se conservan.

## 5. Verificación antes de publicar

Desde la raíz del proyecto:
```sh
npm ci --prefix server
npm ci --prefix client
npm run build --prefix client
node --test server/test/acceso-correo.test.js server/test/auth-unit.test.js server/test/usuarios-capas.test.js
node --test client/test/estructura.test.js client/test/http.test.js
```
Sobre una BD exclusiva de pruebas, ejecutar también:
```sh
cd server
node --test test/auth.test.js test/usuarios-admin.test.js test/usuarios-estructura.test.js test/permisos-api.test.js
```
No usar una BD productiva para pruebas. Probar manualmente con dos buzones y cuentas JEFE/OPERADOR:
- Operador no ve menú ni puede acceder por hash ni mediante API.
- Jefe invita, reenvía y revoca; el enlace anterior no funciona; el aceptado no se reutiliza.
- El usuario nuevo inicia sesión con su contraseña sin cambio forzado.
- Código inválido, expirado o reutilizado no funciona; éxito cierra sesiones en otros navegadores.
- Cambiar correo en Mi perfil deshabilita recuperación hasta autorización del jefe.
- Fallo de Gmail en invitación se muestra como envío sin confirmar; puede reenviarse.
- Comprobar correo en Gmail móvil y escritorio, y en el dominio de producción.

Limitaciones: el envío de recuperación es asíncrono sin una cola persistente (para evitar revelar la
existencia de cuentas); si el proceso reinicia o Gmail falla, se debe solicitar otro código.
Si se requiere garantía de reintento, añadir outbox/worker y monitorización. No se probó Gmail real
ni PostgreSQL en el entorno de preparación. Vite 8 del ZIP contiene binarios de Windows, por lo que
la compilación Linux no pudo ejecutarse; compilar con npm ci en tu entorno antes de publicar.

Para Codex: integrar el parche sobre una rama, revisar el diff, aplicar 079 únicamente en una BD de
prueba, completar la configuración de Gmail sin pedir secretos en chat, ejecutar las verificaciones
anteriores y no desplegar hasta que funcionen los flujos de correo y registro.
