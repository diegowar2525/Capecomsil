# AGENTS.md — Capecomsil

## Alcance

Estas instrucciones recogen únicamente las reglas acordadas en la conversación sobre vigencias y migración de enero de 2026. Para el estado de implementación, decisiones específicas de la carga histórica y tareas pendientes, consultar `docs/CONTEXTO_MIGRACION.md`.

## Vigencias

- Las vigencias de combustible, viáticos, remuneraciones, peajes, tarifas de transporte, tarifas por capacidad y modalidades de tarifa se gestionan por fecha y hora.
- Una configuración nueva comienza automáticamente en el instante actual y cierra la vigencia anterior del mismo ámbito. Cerrar no significa anular ni eliminar.
- Conservar las configuraciones anteriores y las referencias e importes históricos aplicados. Permitir cambios intradía sin solapamientos, mediante intervalos semiabiertos `[inicio, fin)`.
- La API ordinaria no debe permitir establecer vigencias retroactivas. La migración histórica sí puede proporcionar fechas explícitas, respetando las restricciones de integridad.
- Si un chofer ya tiene generado su viático o remuneración diaria, un cambio de configuración durante ese día no sustituye su importe o referencia ni genera un segundo costo diario.

## Costos y gastos

- Los costos operativos se generan automáticamente. Los que admiten resolución deben resolverse mediante el flujo operativo correspondiente, registrando los importes reales y documentos aplicables; no duplicarlos como gastos adicionales.
- La alimentación corresponde a viáticos. Los arreglos y las vulcanizadoras corresponden a mantenimiento correctivo. El diésel corresponde a combustible.
- Reservar el módulo de gastos adicionales para desembolsos que no correspondan a los flujos operativos, como compras de agua para la oficina.

## Continuidad del trabajo

- Respetar la arquitectura, convenciones y componentes existentes del repositorio. Limitar las modificaciones al alcance de la tarea.
- Consultar el documento de continuidad antes de trabajar en los pasos pendientes de esta iniciativa. Verificar el estado real del código y las pruebas; no dar por validados escenarios que todavía no se han ejecutado.
