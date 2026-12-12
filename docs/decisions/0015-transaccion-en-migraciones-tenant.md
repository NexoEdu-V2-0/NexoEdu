# 0015 — Transacción y prueba previa en las migraciones de los colegios

- **Estado:** Aceptada
- **Fecha:** 2026-12-12
- **Decide:** Habith (Scrum Master), con Jorge
- **¿Se aparta del PDF de arquitectura?:** No
- **Cambia:** la parte de migraciones del ADR 0014 (§1). Lo demás del ADR 0014 (carga masiva y métricas) sigue igual.

## Contexto

El ADR 0014 pide que cada colegio reciba una migración completa o se quede como estaba, y dejó a Jorge comprobar si `prisma migrate deploy` ya envuelve cada migración en una transacción (T2.0).

Resultado de la prueba (12 dic, Prisma 7.10.1, Postgres 16 local, con el `tenant_init` real):

- **Prisma no la envuelve.** Ejecuta cada sentencia del `migration.sql` por separado y Postgres guarda cada una apenas termina. Si la segunda falla, la primera queda aplicada y el colegio queda a medias.
- Después de una falla, ese colegio queda bloqueado (P3009) hasta que alguien corra `prisma migrate resolve --rolled-back` contra su schema. Si quedó a medias, el reintento vuelve a fallar ("ya existe") y hay que limpiar a mano.
- Con `BEGIN;`/`COMMIT;` (lo que proponía el ADR 0014) sí es todo o nada, pero Prisma solo muestra `current transaction is aborted` y el error real se pierde.
- Con un bloque `DO $migration$ BEGIN … END $migration$;` también es todo o nada, y Prisma muestra y guarda el error real.
- El ADR 0014 además aceptaba que, si un colegio falla, los que ya pasaron se queden migrados. Para el equipo eso no basta: si algo falla, no debe entrar en ningún colegio.

El detalle de las pruebas está en el PR que trae este ADR.

## Opciones

1. **`BEGIN;`/`COMMIT;` en cada migración (ADR 0014):** todo o nada por colegio, pero el error real se pierde y los colegios que pasaron se quedan migrados.
2. **`DO` en cada migración:** igual que la 1, pero con el error real. Siguen quedando colegios migrados y otros no.
3. **`DO` + prueba previa en todos los colegios antes de aplicar:** si la migración falla en cualquier colegio, no se aplica en ninguno. Cuesta el doble de tiempo por despliegue y código nuevo en el runner.

## Decisión

Opción 3, con cuatro piezas:

1. **Bloque `DO` en cada migración tenant.** Todo `migration.sql` de `prisma/tenant/migrations` va así:

   ```sql
   DO $migration$ BEGIN
     -- SQL que generó Prisma, sin cambios
   END $migration$;
   ```

   - Se usa la etiqueta `$migration$`, no `$$`, para que no choque con funciones o triggers.
   - Dentro del bloque, un `SELECT` suelto se cambia por `PERFORM`.
   - Agregar un valor a un enum y usarlo van en dos migraciones (Postgres no deja usar el valor nuevo en la misma transacción; con `BEGIN` pasa igual).
   - Excepción: lo que Postgres no permite en una transacción (`CREATE INDEX CONCURRENTLY`) va solo en su propia migración, sin `DO`, con el comentario `-- no-transaction: <motivo>` en la primera línea. Se acepta como riesgo porque es una sola sentencia.
   - `tenant_init` no se toca: ya está mergeada.

2. **El `DO` no se pone a mano.** El script `db:migrate:tenant:new <nombre>` genera la migración con `prisma migrate dev --create-only`, la envuelve en el `DO` y quita el `CREATE SCHEMA IF NOT EXISTS "public"` que agrega Prisma. Se revisa en dos lugares:
   - el CI falla si una migración tenant nueva no tiene el `DO` ni la marca `no-transaction`;
   - el runner no aplica una migración pendiente que no lo tenga.

3. **Prueba previa (todo o nada entre colegios).** Antes de aplicar, el runner ensaya cada migración pendiente en cada colegio dentro de una transacción que siempre termina en `ROLLBACK`, con una conexión propia al schema del colegio (nunca `SET search_path` en una conexión compartida). Si falla en cualquier colegio, no se aplica en ninguno, se reporta qué colegio y qué error, y el despliegue se detiene. Si pasa en todos, se aplica de verdad con `prisma migrate deploy`.

4. **`resolve` automático.** Si en la pasada real un colegio falla (por ejemplo, por un corte de conexión), en el siguiente despliegue el runner corre `prisma migrate resolve --rolled-back` en ese colegio y reintenta, **solo si la migración fallida tiene el `DO`**. Si no lo tiene, no la toca: ese colegio pudo quedar a medias y se revisa a mano.

**Cuándo se puede editar una migración mergeada.** Sigue la regla de no editarla, con una excepción: se puede corregir en un PR nuevo si **no se aplicó en ningún colegio** (se ve en `tenant_migration_runs`). Con la prueba previa, este es el caso normal cuando falla. Si ya se aplicó en alguno, se arregla con una migración nueva: Prisma no vuelve a correr una migración aplicada y no avisa si el archivo cambió.

Lo que no cambia del ADR 0014: el despliegue no publica la API nueva si algún colegio falla, y las migraciones siguen expand-contract.

## Consecuencias

- Una migración con un error de SQL o con datos que no la cumplen no entra en ningún colegio. Si un colegio falla en la pasada real, queda entero en la versión anterior y se reintenta solo.
- Cada despliegue con migraciones tenant tarda más, por el ensayo. Mientras se ensaya un colegio, sus tablas quedan bloqueadas por un momento.
- Un corte de conexión en la pasada real todavía puede dejar unos colegios migrados y otros no, por un rato. Es seguro porque la API anterior sigue en Render y las migraciones son expand-contract. El siguiente despliegue lo completa.
- Trabajo en S2 (Jorge): el script `db:migrate:tenant:new`, el chequeo en el CI y en el runner, la prueba previa y el `resolve` automático. Hasta que esté el chequeo, no se mergea ninguna migración tenant nueva (igual que pedía T2.0). Que el chequeo sea obligatorio en los rulesets lo configura Habith.
- Pendiente de revisar en esa misma tarea: si `tenant_init` falla a medias en el provisioning, el reintento (`retry-provisioning`) choca con P3009, porque `tenant_init` no tiene `DO`. El `resolve` automático no aplica ahí. Se resuelve borrando y volviendo a crear el schema del colegio, que está vacío, antes de reintentar.
