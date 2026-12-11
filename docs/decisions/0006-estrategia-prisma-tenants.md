# 0006 — Estrategia de Prisma para schemas por colegio

- **Estado:** Propuesta
- **Fecha:** 2026-12-11
- **Decide:** Habith (revisión del spike HU-70)
- **¿Se aparta del PDF de arquitectura?:** No

## Contexto

Cada colegio tiene su propio schema `tenant_<hex>` con las mismas tablas (ADR 0003, `contratos.md §4`). Antes de construir HU-08 (runner de migraciones) y HU-19 (`TenantPrismaFactory`) había que comprobar que Prisma 7 sirve para esto sin `SET search_path` en conexiones compartidas, también a través del pooler de transacciones de Supabase.

Hipótesis: un cliente generado desde un `schema.prisma` de tenant, instanciado una vez por schema con `new PrismaPg({ connectionString, max }, { schema })`, consulta solo ese schema; y `prisma migrate deploy` con `?schema=<schema>` en la URL aplica las migraciones en ese schema con su propia `_prisma_migrations`.

El spike está en `apps/api/spikes/prisma-dynamic-schema/` (no se importa desde `src/`). Cómo correrlo: su `README.md`.

## Resultados

Prisma 7.10.1 y `@prisma/adapter-pg` 7.10.1. Schemas `tenant_spike_alpha` y `tenant_spike_beta`.

| Prueba | Postgres 16 directo (local) | Postgres 17 en Docker (Windows) | PgBouncer en modo transacción (local) | Supabase, pooler de transacciones (6543) | Supabase, pooler de sesión (5432) |
|---|---|---|---|---|---|
| 1. Aislamiento: cada cliente ve solo lo suyo; el de `public` no ve nada (error P2021, tabla inexistente) | OK | OK | OK | OK | OK |
| 2. 500 consultas en paralelo alternando colegios: respuestas mezcladas | 0 (233 ms) | 0 (316 ms) | 0 (221 ms) | 0 | 0 (10,8 s) |
| 2. SQL calificado (`"tenant_spike_alpha"."students"`) | Sí | Sí | Sí | Sí | Sí |
| 3. `migrate deploy` con `?schema=`: aplica en el schema, 2.ª ejecución sin cambios, `_prisma_migrations` propia, nada en `public` | OK | OK | No aplica (las migraciones nunca van por el pooler de transacciones) | No aplica | OK |
| Memoria con 20 clientes, `max=2` | +106 MB (≈5,3 MB por cliente) | +86 MB (≈4,3 MB por cliente) | — | +58 MB (≈2,9 MB por cliente) | **Falla**: `EMAXCONNSESSION`, máximo 15 clientes (`pool_size: 15`) |
| Conexiones con 20 clientes, `max=2` | +40 (se liberan todas con `$disconnect`) | +40 (se liberan todas) | — | Supavisor reparte las 40 conexiones en pocas conexiones reales (13 → 26 en `pg_stat_activity`) | No llega a abrir las 40 |

Notas:

- Se probó en Postgres 16 local y en el Postgres 17 del `docker-compose.yml` en Windows, con el mismo resultado.
- PgBouncer en modo transacción simula el pooler de transacciones, pero Supabase usa Supavisor. Por eso las columnas de Supabase son las que confirman el resultado.
- Supabase se probó el 11 dic desde Bogotá contra el proyecto de pruebas (`us-east-1`), con las URLs tal como las da el panel, sin parámetros extra. Los schemas de prueba se borraron al terminar.
- Los 10,8 s del pooler de sesión salen de la latencia de red: 500 consultas repartidas en 4 conexiones. No es un problema de Prisma.
- Como Prisma escribe el nombre del schema en cada consulta, no depende de `search_path` y da igual qué conexión física le asigne el pooler.

## Opciones

1. **A, un cliente por schema con `PrismaPg({ ... }, { schema })` (estrategia por defecto):** usa el mismo cliente generado y las consultas salen calificadas con el schema; funciona con pooler de transacciones. Contra: cada cliente cuesta unos 5 MB y `max` conexiones, así que hay que limitar la caché.
2. **B, `SET LOCAL search_path` en una transacción sobre una conexión dedicada:** solo para migraciones, si `?schema=` no funcionara. No hizo falta.
3. **C, SQL a mano con nombres calificados (`$queryRaw` + helper):** sin el cliente tipado de Prisma; mucho más trabajo y más riesgo de errores en S1. No hizo falta.

## Decisión

Se confirma la **opción A** para consultas y **`prisma migrate deploy` con `?schema=`** para migraciones (siempre con `DIRECT_URL`). Las pruebas en Supabase dieron el mismo resultado que en local.

## Consecuencias

- `contratos.md §4` no cambia: la interfaz y la estrategia por defecto quedan como están.
- **HU-19 (`TenantPrismaFactory`):** un `PrismaClient` de `src/generated/tenant` por schema con `new PrismaPg({ connectionString: DATABASE_URL, max: TENANT_DB_POOL_MAX }, { schema })`, en un `Map` con expulsión del menos usado y `$disconnect`. Con los valores de `contratos.md §9` (`TENANT_CLIENT_CACHE_SIZE=20`, `TENANT_DB_POOL_MAX=2`) son unos 100 MB y hasta 40 conexiones al pooler, además de las del Core. Render Free tiene 512 MB, así que 20 es un tope razonable; no conviene subirlo sin medir.
- **HU-08 (runner):** `TenantMigrator.migrateSchema` puede correr `prisma migrate deploy --config prisma.tenant.config.ts` con `DIRECT_URL` + `?schema=<schema>` (respetando los parámetros que ya traiga la URL, como `sslmode`). Cada schema guarda su historial en su propia `_prisma_migrations`.
- **Ojo en HU-08:** `prisma migrate diff`/`migrate dev` agregan `CREATE SCHEMA IF NOT EXISTS "public"` al SQL generado. En las migraciones de tenant hay que quitarlo y revisar que el SQL no nombre ningún schema (`contratos.md §4.2`).
- **Los clientes de colegio van siempre por `DATABASE_URL` (pooler de transacciones, 6543), nunca por `DIRECT_URL`.** El pooler de sesión de Supabase permite solo 15 conexiones y con 20 colegios en caché (`max=2`) se agota (`EMAXCONNSESSION`). `DIRECT_URL` queda solo para migraciones y provisioning, que corren de a un schema y con pocas conexiones. En la Alcaldía, sin pooler, el tope lo pone `max_connections` de Postgres: 20 × 2 + Core cabe en el valor por defecto (100).
- Si alguien agrega `sslmode=require` a las URLs de Supabase, `pg` 8 lo trata como `verify-full` y falla con "self-signed certificate in certificate chain". Las URLs se usan tal como las da Supabase (así están hoy en Render); si algún día se exige SSL, hay que usar `uselibpqcompat=true&sslmode=require` o configurar el certificado de Supabase.
