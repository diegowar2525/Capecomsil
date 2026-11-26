# Convenciones de traductores de errores

Los traductores de errores interpretan de forma síncrona los errores generados por PostgreSQL. Reciben un objeto de error y devuelven un objeto con las propiedades `status` y `message`, o `null` cuando no reconocen el error.

No consultan modelos, no abren transacciones, no acceden a objetos HTTP ni modifican el error recibido.

- Usar CommonJS, cuatro espacios, comillas dobles, punto y coma y funciones `const translateNombreError = (error) => { ... };`.
- Declarar las importaciones al inicio del archivo.
- Declarar todas las funciones antes de `module.exports` y exportarlas por nombre mediante un único bloque de exportación al final del archivo.
- Usar llaves en condiciones y bucles; los callbacks breves pueden usar expresiones.
- Usar `error` como parámetro de los traductores.
- Devolver objetos `{ status, message }` para errores reconocidos y `null` cuando no exista una coincidencia.
- Declarar los objetos de respuesta con mensajes explícitos en varias líneas. Los retornos con propiedades abreviadas, como `return { status, message };`, pueden mantenerse en una sola línea.
- Mantener los diccionarios de restricciones en formato compacto, con una entrada por línea.
- Reutilizar `common.errors.js` para las traducciones genéricas y contextuales compartidas.
- Conservar los nombres exportados, los mensajes públicos, los códigos HTTP y el orden de evaluación existente.

## Responsabilidades

Cada archivo de errores gestiona las restricciones y excepciones correspondientes a su módulo funcional.

Los traductores específicos identifican restricciones y excepciones conocidas. Los traductores contextuales identifican errores comunes mediante el código de PostgreSQL y la tabla afectada.

El archivo `index.js` coordina los traductores respetando el siguiente orden:

1. Traducciones específicas.
2. Traducciones contextuales por tabla.
3. Traducción común de respaldo.

El traductor común no debe interceptar errores antes de que los traductores específicos tengan oportunidad de reconocerlos.

## Seguridad

No exponer consultas SQL, trazas de ejecución, credenciales ni detalles internos de PostgreSQL en los mensajes públicos.

Las excepciones personalizadas de la base de datos deben identificarse preferentemente mediante `error.constraint`. Cuando no exista un identificador, se pueden utilizar coincidencias exactas con mensajes conocidos.

Los errores desconocidos deben retornar `null` para que el middleware global determine la respuesta correspondiente.

## Preservación del comportamiento

La estandarización no debe modificar las reglas de negocio, los códigos HTTP, los mensajes públicos ni la prioridad de los traductores.

No sustituir automáticamente traducciones específicas por traducciones genéricas cuando sus contratos sean diferentes.

Los traductores no deben lanzar excepciones HTTP. La creación de errores mediante `createHttpError` y el envío de respuestas corresponden a los componentes responsables de dichas operaciones.