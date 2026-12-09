# Stack de NexoEdu v2

| Capa | Tecnología | Estado |
|---|---|---|
| Backend | NestJS (TypeScript), una sola aplicación modular | Definido (PDF) |
| ORM | Prisma: `CorePrismaService` (schema `public`) + `TenantPrismaFactory` (schema `tenant_<hex>`) | Definido; estrategia por colegio a validar en el spike HU-70 (Sprint 0) |
| Base de datos | PostgreSQL, una base: `public` + un schema por institución | Definido (PDF) |
| API | REST + Swagger/OpenAPI, bearer auth, header `X-Tenant-Id` como selector | Definido (PDF) |
| Auth | JWT de vida corta + refresh token rotatorio y revocable, Argon2id. MFA del superadmin pendiente (HU-17, hoy Could) | Definido (PDF); MFA por decidir |
| Colas | BullMQ + Redis para importaciones, exportaciones y agregación de métricas | Propuesto (PDF) |
| Correo | Brevo por API HTTP (gratis, 300 correos/día), cambiable por variables de entorno; Render Free bloquea SMTP | Definido (8 dic) |
| Frontend | React + Vite (SPA) con React Router, TanStack Query, react-hook-form + zod y Tailwind v4, desplegado en Vercel | Definido (9 dic, ADR 0011) |
| Tipos compartidos | `packages/shared` (DTOs y tipos front/back) | Definido (planificación) |
| Repositorio | Monorepo `apps/api`, `apps/web`, `packages/shared`, `docs/` | Definido (planificación) |

## Versiones fijadas (esqueleto del 8 dic 2026)
| Herramienta | Versión |
|---|---|
| Node.js | 22 |
| pnpm + Turborepo | pnpm 10.28 (workspaces) |
| TypeScript | 5.9 |
| NestJS | 12.6 |
| Prisma | 7.10.1 con `@prisma/adapter-pg` |
| React / Vite | 19.3 / 8.4 |
| React Router / TanStack Query | 8.5 / 5.108 |
| Vitest | 5.1 |
| PostgreSQL | 17 en local; Supabase en pruebas |

El spike de schemas dinámicos (Anexo B del PDF) confirma si esta versión de Prisma sirve para el patrón de tenants.

## Pendiente de fijar
- Estilos del frontend: la v1 usaba Tailwind v4 con tokens propios; la idea es conservar esa identidad visual.
- Pruebas: Vitest en la web; en la API, por definir. E2E (Playwright) por definir.

## Entornos
- **Producción:** servidor de la Alcaldía. ⚠️ Aún sin acceso.
- **Pruebas mientras tanto:** frontend en **Vercel** (rewrite de `/api` a Render en `apps/web/vercel.json`), API NestJS en **Render** (contenedor Docker) y PostgreSQL en **Supabase** usado como Postgres puro (schemas `public` + `tenant_<hex>`). Ver ADR 0002 para que el traslado sea fácil.
- **Local:** PostgreSQL y Redis en Docker Compose.
