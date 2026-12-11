# Spike HU-70: Prisma 7 con un schema por colegio

Prueba si un mismo cliente generado de Prisma, instanciado una vez por schema con `PrismaPg(..., { schema })`, consulta solo ese schema (también por el pooler de transacciones), y si `prisma migrate deploy` con `?schema=` migra cada schema por separado. El resultado y la decisión están en [`docs/decisions/0006-estrategia-prisma-tenants.md`](../../../../docs/decisions/0006-estrategia-prisma-tenants.md).

**Nada de esta carpeta se importa desde `src/`.** No es código de la API.

## Archivos

| Archivo | Qué hace |
|---|---|
| `schema.prisma`, `prisma.config.ts` | Schema mínimo (`students(id, name)`) y config del CLI. El cliente se genera en `generated/` (ignorado por git). |
| `migrations/` | Una migración sin nombre de schema. |
| `migrate.ts` | Prueba 3: migra `tenant_spike_alpha` y `tenant_spike_beta` y revisa `_prisma_migrations` por schema. Va primero porque crea las tablas. |
| `isolation.ts` | Prueba 1: cada colegio ve solo lo suyo y el cliente de `public` no ve nada. |
| `concurrency.ts` | Prueba 2: 500 consultas en paralelo, cuenta respuestas mezcladas y muestra el SQL. |
| `memory.ts` | Memoria y conexiones con 20 clientes y `max=2`. |
| `cleanup.ts` | Borra los dos schemas de prueba. |

## Cómo correrlo

Todo desde `apps/api`. Las URLs van como variables de entorno en tu terminal (o en tu `.env` local, que nunca se sube):

- `SPIKE_DIRECT_URL`: conexión directa o pooler de **sesión** (5432). La usan `migrate.ts` y `cleanup.ts`.
- `SPIKE_DATABASE_URL`: la conexión que se quiere probar (5432 o 6543).

```bash
pnpm exec prisma generate --config spikes/prisma-dynamic-schema/prisma.config.ts

pnpm exec tsx spikes/prisma-dynamic-schema/migrate.ts
pnpm exec tsx spikes/prisma-dynamic-schema/isolation.ts
pnpm exec tsx spikes/prisma-dynamic-schema/concurrency.ts
pnpm exec tsx spikes/prisma-dynamic-schema/memory.ts
pnpm exec tsx spikes/prisma-dynamic-schema/cleanup.ts
```

Cada script imprime `OK` o `FALLA` por comprobación y sale con código 1 si algo falla.

### En Supabase de pruebas

1. **Avísale a Habith antes** de crear los schemas.
2. Exporta `SPIKE_DIRECT_URL` con el *Session pooler* (5432) y corre `migrate.ts`.
3. Con `SPIKE_DATABASE_URL` en el *Transaction pooler* (6543), corre `isolation.ts`, `concurrency.ts` y `memory.ts`.
4. Repite el paso 3 con `SPIKE_DATABASE_URL` en el *Session pooler* (5432).
5. Corre `cleanup.ts` y confirma en Supabase que ya no están los schemas.
6. Copia los números en la tabla de resultados del ADR 0006.
