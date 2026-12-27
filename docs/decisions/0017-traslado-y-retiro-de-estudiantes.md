# 0017 — Traslado y retiro de estudiantes: lo resuelven los colegios

- **Estado:** Propuesta (la acepta Habith al aprobar el PR)
- **Fecha:** 2026-12-27
- **Decide:** Habith (Scrum Master)
- **¿Se aparta del PDF de arquitectura?:** No. Completa el traslado que el ADR 0005 dejó representado y sin flujo.
- **Cierra:** la decisión abierta 4 de `docs/context/DEBT.md`. Cambia una regla del ADR 0014: un documento de otro colegio deja de ser error **si ese colegio ya lo retiró**.

## Contexto
El documento es único en todo el sistema (ADR 0004). Cuando un estudiante cambia de colegio, el nuevo no lo puede matricular porque el documento "ya existe", y no había forma de liberarlo.

## Opciones
1. **Lo hace el superadmin:** un solo paso / la Alcaldía no hace ese trámite en la realidad. Descartada por Habith.
2. **Solo lo pide el estudiante (A):** queda la evidencia de la familia / no sirve para quien nunca activó su cuenta.
3. **Solo lo retira el colegio (B):** es lo más corto / la familia no participa.
4. **Las dos (C):** el estudiante lo pide y el colegio también puede retirarlo directamente.

## Decisión
La opción 4.

**Decidido por Habith (27 dic):**
- El estudiante lo pide en "Mis trámites", con su motivo. El colegio acepta o rechaza, por ahora por cualquier motivo.
- El admin también puede retirarlo desde su ficha.
- El superadmin no interviene; solo lo ve en la auditoría.

**Propuesto al construirlo, para que Habith lo confirme:**
- Si es menor, la petición lleva los datos del acudiente, igual que el consentimiento.
- Hay una sola petición abierta a la vez (índice único parcial). Mientras está pendiente, el estudiante sigue activo y puede cancelarla.
- El rechazo lleva una respuesta escrita y se puede volver a pedir.
- Al retirarlo queda `INACTIVE` con `withdrawn_at`, pierde el acceso y sus datos se conservan. Un egresado no se retira.
- Al iniciar sesión con su contraseña correcta ve que su colegio registró su retiro y que entrará cuando otro lo matricule (aprobado por Habith el 27 dic). Con la contraseña errada ve el mensaje genérico, para no revelar el retiro.
- `end_reason` suma `WITHDRAWN`, para distinguir un retiro de un traslado.
- **El colegio nuevo lo matricula con su documento**, a mano o por carga masiva. Conserva su usuario, correo y contraseña; el colegio nuevo le pide su propia autorización de datos.
- Si sigue activo en otro colegio, se rechaza **sin decir cuál**, porque es un dato de un menor.
- Para evitar matricular a otra persona por un número mal escrito, el tipo de documento y la fecha de nacimiento deben coincidir con los del colegio anterior. Es la única lectura del schema de otro colegio: la hace el servidor, solo para documentos ya retirados, y nunca devuelve el dato.

## Consecuencias
- Si el colegio anterior se demora, el estudiante queda esperando y nadie más lo puede destrabar.
- Si la fecha de nacimiento quedó mal en el colegio anterior, el nuevo no lo puede matricular hasta aclararlo; hoy el dato se corrige con otra carga masiva del colegio anterior antes de retirarlo.
- El historial y las campañas del colegio anterior no pasan al nuevo.
- Más adelante, con un colegio de prueba, se revisa si rechazar debe limitarse a trámites pendientes.
