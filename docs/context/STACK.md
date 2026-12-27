# Stack de NexoEdu v2

| Capa | Tecnología | Estado |
|---|---|---|
| Backend | NestJS (TypeScript), una sola aplicación modular | Definido (PDF) |
| ORM | Prisma: `CorePrismaService` (schema `public`) + `TenantPrismaFactory` (schema `tenant_<hex>`) | Definido; estrategia por colegio a validar en el spike HU-70 (Sprint 0) |
| Base de datos | PostgreSQL, una base: `public` + un schema por institución | Definido (PDF) |
| API | REST + Swagger/OpenAPI, bearer auth, header `X-Tenant-Id` como selector | Definido (PDF) |
| Auth | JWT de vida corta + refresh token rotatorio y revocable, Argon2id. MFA del superadmin pendiente (HU-17, hoy Could) | Definido (PDF); MFA por decidir |
| Cookie de sesión | `cookie-parser` (middleware oficial de Express) solo en `POST /auth/refresh` para leer `nx_refresh`; Express 5 no interpreta cookies solo. No cambia el contrato de la cookie (`contratos.md §5`) | Aprobado (11 dic, Habith) |
| Colas | BullMQ + Redis para importaciones, exportaciones y agregación de métricas. En pruebas, Redis en Render Key Value | Propuesto (PDF); Render Key Value aprobado (9 dic) |
| Correo | Brevo por API HTTP (gratis, 300 correos/día), cambiable por variables de entorno; Render Free bloquea SMTP | Definido (8 dic) |
| Frontend | React + Vite (SPA) con React Router, TanStack Query, react-hook-form + zod y Tailwind v4, desplegado en Vercel | Definido (9 dic, ADR 0011) |
| Tipos compartidos | `packages/shared` (DTOs y tipos front/back) | Definido (planificación) |
| Repositorio | Monorepo `apps/api`, `apps/web`, `packages/shared`, `docs/` con pnpm workspaces. Los scripts de la raíz usan `pnpm -r` (sin Turborepo) | Definido (9 dic) |
| Mapa (S4) | Leaflet + react-leaflet con GeoJSON local y teselas de OpenStreetMap | Aprobado (9 dic). Las teselas públicas de OSM no tienen garantía de servicio: revisar con la Alcaldía |
| Proxy inverso (Alcaldía) | Nginx (no Caddy) | Aprobado (9 dic) |
| Archivos (imágenes de campañas) | `StorageService` con adaptador S3 estándar (en pruebas, Supabase Storage: bucket privado, URLs firmadas) y disco local en Docker y en la Alcaldía; `sharp` valida y borra EXIF | Aprobado (10 dic, ADR 0012); S3 aprobado (26 dic, ADR 0016) |
| Tareas programadas | `@nestjs/schedule` dentro de la API (métricas, recordatorios). En pruebas, como Render Free se duerme, se corren a mano; sin workflows programados ni monitores externos como UptimeRobot | Aprobado (9 dic) |

## Versiones fijadas (esqueleto del 8 dic 2026)
| Herramienta | Versión |
|---|---|
| Node.js | 24 |
| pnpm | 10.34 (workspaces) |
| TypeScript | 6.0 |
| NestJS | 12.6 |
| Prisma | 7.10.1 con `@prisma/adapter-pg` |
| React / Vite | 19.3 / 8.4 |
| React Router / TanStack Query | 8.5 / 5.108 |
| Vitest | 5.1 |
| PostgreSQL | 17 en local; Supabase en pruebas |

El spike de schemas dinámicos (Anexo B del PDF) confirma si esta versión de Prisma sirve para el patrón de tenants.

## Soporte de versiones (revisado el 12 dic 2026)
Antes de entregar a la Alcaldía, todo debe quedar en una versión con soporte vigente. El plan está en Jira (NEXOEDU-403).

| Herramienta | Soporte hasta | Plan |
|---|---|---|
| Node.js 24 | 30 abr 2028 | Hecho (antes Node 22, que muere el 30 abr 2027), NEXOEDU-406. No se pasa a 26 por decisión del equipo (12 dic) |
| TypeScript 6.0 | Rama actual de 6.x | TS 7 cuando typescript-eslint lo soporte, no antes |
| PostgreSQL 17 | Nov 2029 | Sin cambios; Supabase ya está en 17 |
| nginx (imagen de la web) | Sale un parche casi cada mes | Imagen oficial `nginx` 1.30.x (rama estable), corriendo sin root. Se dejó `nginx-unprivileged` porque su última versión (1.31.7) ya no recibe los parches de seguridad. Mantenerla al día, NEXOEDU-405 |

`@types/node` va siempre con el mismo major que Node (por eso no se sube a 26 mientras estemos en 22 o 24).

## Pendiente de fijar
- Estilos del frontend: la v1 usaba Tailwind v4 con tokens propios; la idea es conservar esa identidad visual.

## Pruebas
- Web, API y shared: Vitest. En la API, con `unplugin-swc` para la metadata de los decoradores y supertest para las e2e. Se usó Jest al inicio del Sprint 0, pero NestJS 12 se publica solo como ESM y Jest (Node 22) no lo carga (10 dic, aprobado por Habith).
- Sin Playwright ni otras pruebas e2e en navegador (decidido el 9 dic): las pruebas e2e de la API con supertest cubren los flujos.

## Entornos
- **Producción:** servidor de la Alcaldía. ⚠️ Aún sin acceso.
- **Pruebas mientras tanto:** frontend en **Vercel** (rewrite de `/api` a Render en `apps/web/vercel.json`), API NestJS en **Render** (contenedor Docker) y PostgreSQL en **Supabase** usado como Postgres puro (schemas `public` + `tenant_<hex>`). Ver ADR 0002 para que el traslado sea fácil.
- **Local:** PostgreSQL en Docker Compose; Redis se suma en el Sprint 2.
