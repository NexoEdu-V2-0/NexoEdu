---
name: nx-review
description: Revisión crítica del diff actual o de un PR de NexoEdu v2 contra el plan, la arquitectura multitenant y la seguridad, con hallazgos por severidad.
argument-hint: "[rama, PR o plan; vacío = diff contra main]"
---
Revisa: **$ARGUMENTS** (si está vacío, `git diff main...HEAD`).

Lee el plan asociado y `CLAUDE.md`. Revisa en este orden:
1. **Aislamiento de tenants:** schema resuelto solo en backend, módulos sin `PrismaClient` ni `schemaName`, ownership verificado, sin estado global, caché con `tenantId`, jobs que llevan `tenantId`.
2. **Seguridad y datos de menores:** SQL parametrizado e identificadores validados, DTOs con whitelist, nada sensible en logs ni respuestas de error, auth/roles correctos, secretos fuera del repo.
3. **Correctitud:** cumple las tareas y criterios del plan, casos borde, migraciones compatibles (expand-contract), Core vs tenant.
4. **Pruebas:** existen para los criterios, incluyen acceso cruzado cuando aplica, ninguna omitida.
5. **Legibilidad para un equipo junior:** código sencillo, nombres claros, JSDoc y comentarios en español donde hacen falta, sin abstracciones innecesarias; convenciones de `docs/context/CONVENTIONS.md`, código muerto, duplicación.

Entrega una lista agrupada:
- 🔴 **Bloqueante** (no se puede mergear)
- 🟠 **Importante** (corregir en este PR)
- 🟡 **Menor** (sugerencia)

Cada hallazgo con `archivo:línea`, el problema y la corrección propuesta. Si no hay bloqueantes, dilo explícitamente. No modifiques código.
