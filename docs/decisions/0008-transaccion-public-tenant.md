# 0008 — Transacción entre public y el schema del colegio

- **Estado:** Aceptada (Habith, 14 dic 2026)
- **Fecha:** 2026-12-14
- **Decide:** Daniel
- **¿Se aparta del PDF de arquitectura?:** No

## Contexto

HU-27 y HU-38 crean la cuenta, la membresía y el registro global del documento en
`public`, además del estudiante en el schema de su colegio. Los clientes Prisma
de Core y del colegio administran conexiones distintas. Si uno confirma primero
y el otro falla, puede quedar una identidad sin estudiante o un estudiante sin cuenta.

## Opciones

1. Usar una sola transacción del cliente del colegio y escribir en `public`
   con SQL parametrizado. PostgreSQL puede confirmar los cambios en ambos schemas
   en la misma conexión.
2. Usar los dos clientes con transacciones separadas y compensar si falla el
   segundo. Un cierre del proceso entre el fallo y la compensación puede dejar
   datos a medias.

## Decisión

Se elige la primera opción. El llamador abre
`TenantPrismaFactory.forCurrentTenant().$transaction(...)` y pasa ese mismo
cliente transaccional a `PublicIdentityWriter` y a las operaciones sobre
`students`. El colegio sale del contexto de la petición.

El llamador reserva el UUID del estudiante. El writer registra la cuenta
pendiente de activación, la membresía activa con rol `STUDENT` y el perfil global
que apunta a ese UUID. Para llegar a las tablas de Core usa `$executeRaw` con
plantillas etiquetadas y los nombres fijos `public.users`,
`public.tenant_memberships` y `public.student_profiles`. Devuelve el UUID de
usuario que el llamador guarda en `students.user_id`.

Según el [ADR 0014](0014-integridad-de-datos.md), la carga se valida por completo
antes de confirmar y conserva las filas normalizadas en `import_rows`. Al
confirmar, HU-38 revalida documentos y correos. Dentro de una única transacción,
crea las filas nuevas por bloques, actualiza por documento las del mismo colegio
y registra sus cambios en el historial. Un documento de otro colegio impide
confirmar el lote.

## Consecuencias

- Si la escritura en cualquiera de los dos schemas falla, el error sale de la
  transacción y PostgreSQL revierte las escrituras en ambos.
- El cliente del colegio sigue usando `DATABASE_URL`. El [ADR 0009](0009-roles-de-base-de-datos.md)
  concede al rol de ejecución los permisos para estas escrituras.
- La emisión de tokens y el envío de invitaciones ocurren después de confirmar
  los datos, en las historias que implementan esos flujos.
