# 0004 — Roles, consentimiento e identidad: ajustes al PDF

- **Estado:** Aceptada
- **Fecha:** 2026-12-08
- **Decide:** Habith (Scrum Master)
- **¿Se aparta del PDF de arquitectura?:** Sí, en el alcance funcional (secciones 3, 7, 11.4 y 12). La arquitectura técnica no cambia.

## Contexto
El PDF describe una plataforma con docentes, acudientes, egresados como rol propio y cargas masivas por lotes. NexoEdu v2 se entrega el 10 de enero de 2027 a la Alcaldía, solo para colegios, con un equipo de 5 personas. Hacía falta recortar el alcance sin perder lo que pide la ley ni la promesa de aislamiento.

## Opciones
1. **Implementar todo lo del PDF:** completo, pero no cabe en cinco sprints de una semana.
2. **Ajustar el alcance a lo que el producto necesita hoy:** dejar el modelo listo para crecer, pero construir solo los roles y flujos que la Alcaldía va a usar en la demo y el piloto.

## Decisión
Opción 2.
- **Roles:** solo `SUPER_ADMIN`, `INSTITUTION_ADMIN` y `STUDENT`. Egresado es un **estado** del estudiante, no un rol. No hay docentes ni padres como usuarios.
- **Consentimiento (Ley 1581):** si el estudiante es menor de edad, el padre o acudiente entra con la cuenta del estudiante y da la autorización ahí mismo; se guardan sus datos (nombre, documento, parentesco), la versión de la política, la fecha y la IP. El estudiante mayor de edad consiente solo. Sin consentimiento no se usa el sistema. Los registros solo se agregan, nunca se editan ni se borran.
- **Registro:** el colegio precarga al estudiante (formulario o carga masiva) y el estudiante activa su cuenta por correo. Nadie se registra solo.
- **Identidad:** el documento del estudiante es **único en todo el sistema**, con restricción `UNIQUE` en `public`, además de validarlo en el archivo y contra la base.
- **Carga masiva:** plantilla fija Excel/CSV con validación previa en modo **todo o nada**: si una fila falla no se guarda nada y se muestran los errores por fila. El PDF sugiere lotes con transacciones acotadas; aquí se prefiere la consistencia y se limita el tamaño del archivo.
- **Graduados:** cada colegio nace con una campaña del sistema "Graduados", visible solo para grado 11 marcado "por graduarse".

## Consecuencias
- Las tablas de docentes y acudientes del PDF no se crean. Si más adelante se agregan, el modelo de membresías ya lo permite.
- Queda abierto cómo se traslada un estudiante entre colegios con el documento único global (ver `docs/context/DEBT.md`).
- La carga todo o nada escribe en `public` y en el schema del colegio; su diseño transaccional se define en la historia de inserción (HU-38).
- Antes de producción, el texto de la política y el flujo del acudiente deben revisarse con el área jurídica de la Alcaldía.
