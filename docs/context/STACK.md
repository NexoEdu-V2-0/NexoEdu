# Stack de NexoEdu v2

| Capa | Tecnología | Estado |
|---|---|---|
| Backend | NestJS (TypeScript), una sola aplicación modular | Definido (PDF) |
| ORM | Prisma: `CorePrismaService` (schema `public`) + `TenantPrismaFactory` (schema `tenant_<hex>`) | Definido; patrón a validar en el spike (fase 1) |
| Base de datos | PostgreSQL, una base: `public` + un schema por institución | Definido (PDF) |
| API | REST + Swagger/OpenAPI, bearer auth, header `X-Tenant-Id` como selector | Definido (PDF) |
| Auth | JWT de vida corta + refresh token rotatorio y revocable, Argon2id o bcrypt, MFA para superadmin/admin | Definido (PDF) |
| Colas | BullMQ + Redis para importaciones, exportaciones y agregación de métricas | Propuesto (PDF) |
| Frontend | Next.js + React, desplegado en Vercel | Definido (equipo) |
| Tipos compartidos | `packages/shared` (DTOs y tipos front/back) | Definido (planificación) |
| Repositorio | Monorepo `apps/api`, `apps/web`, `packages/shared`, `docs/` | Definido (planificación) |

## Pendiente de fijar
- ⚠️ Supuesto: gestor de paquetes y orquestador del monorepo (pnpm workspaces + Turborepo es la opción natural). Decidir con `/nx-decide`.
- Versiones exactas de Node.js, NestJS, Prisma y PostgreSQL. Se fijan en el spike de schemas dinámicos (Anexo B del PDF) y se registran aquí.
- Estilos del frontend: la v1 usaba Tailwind v4 con tokens propios; la idea es conservar esa identidad visual.
- Pruebas: framework (Jest/Vitest) y e2e (Playwright) por definir.

## Entornos
- **Producción:** servidor de la Alcaldía. ⚠️ Aún sin acceso.
- **Pruebas mientras tanto:** frontend en Vercel; backend y PostgreSQL por definir (opciones: Render/Railway + Neon/Supabase, o Docker en un servidor propio). Decidir con `/nx-decide`.
- **Local:** PostgreSQL y Redis en Docker Compose.
