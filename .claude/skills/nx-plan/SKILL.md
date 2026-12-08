---
name: nx-plan
description: Diseña el plan de un cambio en NexoEdu v2 y lo escribe en docs/plans/ sin escribir código. Úsalo antes de cualquier implementación.
argument-hint: "<descripción del cambio o clave de Jira>"
---
Vas a planear: **$ARGUMENTS**

No escribas código de producción en este paso.

1. **Contexto.** Lee `docs/context/` completo y los ADR de `docs/decisions/` que apliquen. Si hay historia de Jira, léela (criterios de aceptación). Si el cambio porta algo de la v1, ubica qué (ver `docs/context/V1.md`) y léelo en el repo de la v1.
2. **Piensa críticamente.** Identifica riesgos: aislamiento entre tenants, datos de menores, migraciones Core vs tenant, rendimiento, impacto en front y back. Si hay más de una forma razonable de hacerlo, propone 2 o 3 alternativas con pros y contras y recomienda una. Si la decisión es de arquitectura, sugiere `/nx-decide`.
3. **Escribe el plan** copiando `docs/plans/_TEMPLATE.md` a `docs/plans/NNN-slug.md` (NNN = siguiente número libre). Cada tarea debe:
   - poder ejecutarla un subagente sin tu contexto (archivos a leer y a tocar, qué hacer, cómo verificarlo);
   - ser lo bastante pequeña para un commit;
   - indicar si es para `coder` o `tester`.
4. **Supuestos.** Marca con `⚠️ Supuesto` lo que no pudiste confirmar.
5. **Detente.** Resume el plan en pocas líneas y pide aprobación. No ejecutes `/nx-implement` por tu cuenta.
