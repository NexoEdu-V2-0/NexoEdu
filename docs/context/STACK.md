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
| Frontend | Next.js + React, desplegado en Vercel | Definido (equipo) |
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
| Next.js / React | 16.5 (output standalone) / 19.3 |
| PostgreSQL | 17 en local; Supabase en pruebas |

El spike de schemas dinámicos (Anexo B del PDF) confirma si esta versión de Prisma sirve para el patrón de tenants.

## Pendiente de fijar
- Estilos del frontend: la v1 usaba Tailwind v4 con tokens propios; la idea es conservar esa identidad visual.
- Pruebas: framework (Jest/Vitest) y e2e (Playwright) por definir.

## Entornos
- **Producción:** servidor de la Alcaldía. ⚠️ Aún sin acceso.
- **Pruebas mientras tanto:** frontend en **Vercel**, API NestJS en **Render** (contenedor Docker) y PostgreSQL en **Supabase** usado como Postgres puro (schemas `public` + `tenant_<hex>`). Ver ADR 0002 para que el traslado sea fácil.
- **Local:** PostgreSQL y Redis en Docker Compose.
