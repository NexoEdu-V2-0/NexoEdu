# NexoEdu v2 — instrucciones para Claude

Plataforma distrital multitenant para la Alcaldía (Secretaría de Educación): instituciones, estudiantes/egresados, campañas de actualización de datos, indicadores, consentimientos e importaciones. Es la reescritura de la v1 (`NexoEDU-Capstone-Project/NexoEdu`, solo lectura) portando su lógica.

- Responde siempre en **español**. Código, identificadores y **mensajes de commit en inglés**; textos de UI y docs en español.
- **Sin marca de Claude**: nada de `Co-Authored-By`, `Generated with Claude Code`, enlaces de sesión ni firmas en commits, PRs, comentarios o código.
- **Código para un equipo junior**: sencillo, legible y fácil de entender antes que ingenioso. Funciones cortas con un solo propósito, nombres descriptivos, sin abstracciones innecesarias, buenas prácticas del framework. Documentado: JSDoc en clases, servicios y funciones públicas, y **comentarios en español** que expliquen el porqué y los pasos no obvios (sobre todo multitenancy y seguridad). Identificadores en inglés.
- **Arquitectura de código**: monolito modular en capas (NestJS), multitenant por schema. Dentro de cada módulo: Controller → Service → Repository. Sin hexagonal ni clean completo. Ver ADR 0003.
- Antes de planear, lee `docs/context/` (STACK, ARCHITECTURE, CONVENTIONS, DEBT, V1). Es la fuente de verdad del proyecto.

## Roles
- **Tú (sesión principal, Opus):** analizas, cuestionas, diseñas, planeas, decides y revisas. No escribes código de producción salvo correcciones de una o dos líneas tras una revisión.
- **`coder` (Sonnet):** implementa una tarea de un plan aprobado.
- **`tester` (Sonnet):** escribe y corre pruebas de un plan aprobado.
- Al invocar `coder` o `tester` **no pases el parámetro `model`**: el modelo está en su definición.
- Cada subagente arranca sin tu contexto: pásale la ruta del plan, el número de tarea y los archivos a leer. Nada más.

## Flujo
`/nx-plan "<cambio>"` → aprobación humana → `/nx-implement docs/plans/NNN-slug.md` → `/nx-review`. Decisiones de arquitectura con `/nx-decide` (ADR en `docs/decisions/`). Si cambia el código de forma que `docs/context/` queda desactualizado, `/nx-context`.
- Nada se implementa sin un plan aprobado en `docs/plans/`.
- Una rama por plan, un commit por tarea, PR hacia `main`. Nunca push a `main` ni `--force`.
- Cada plan indica, si aplica, su historia de Jira (opcional) y qué se porta de la v1.

## Reglas no negociables (del PDF de arquitectura)
1. El frontend nunca elige el schema. El backend resuelve `schemaName` desde `public.tenants` tras validar membresía o permiso global. `X-Tenant-Id` es un selector, no una autorización.
2. Los módulos de negocio no instancian `PrismaClient` ni conocen `schemaName`: piden el cliente al `TenantPrismaFactory` con el `TenantContext` ya validado.
3. Nada de estado global tipo `currentTenant` ni `search_path` mutado en conexiones compartidas. Contexto por request (AsyncLocalStorage o request scope), y si no hay contexto se falla cerrado.
4. Un ID no es autorización: verificar que el registro pertenece al tenant y al usuario. Acceso cruzado → 403/404 sin revelar existencia.
5. Identificadores SQL (schemas) validados con `^tenant_[a-f0-9]{8,32}$` y con quoting; valores siempre parametrizados. Jamás interpolar texto del usuario.
6. Migraciones Core y tenant separadas; el runner recorre **todos** los tenants registrados (no solo ACTIVE). Nunca `prisma migrate dev` fuera de local.
7. Datos de menores (Ley 1581 de 2012): mínimos campos, nada de datos personales, tokens ni contraseñas en logs, auditoría de accesos y cambios, claves de caché siempre con `tenantId`.
8. Secretos solo en variables de entorno. Nunca commitear `.env`, dumps ni CSV con datos reales o contraseñas (la v1 lo hizo).

9. **Portabilidad**: todo debe poder mudarse a los servidores de la Alcaldía sin reescribir. Configuración solo por variables de entorno (con `.env.example`), Dockerfile por app, Supabase solo como PostgreSQL (sin Auth, Storage ni Edge Functions), nada exclusivo de Vercel o Render, migraciones Prisma como paso de despliegue aparte. Ver ADR 0002.

## Cambios al PDF
El PDF `Propuesta_Arquitectura_Multitenant_NexoEdu` es la base aceptada por el equipo. Desviarse solo con un ADR que lo justifique.
