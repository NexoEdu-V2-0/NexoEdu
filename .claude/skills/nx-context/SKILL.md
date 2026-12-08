---
name: nx-context
description: Revisa el código del repo y actualiza docs/context/ (STACK, ARCHITECTURE, CONVENTIONS, DEBT) para que siga siendo fiel a lo que existe.
argument-hint: "[área a revisar; vacío = todo]"
disable-model-invocation: true
---
Área: **$ARGUMENTS** (vacío = todo el repo).

1. Lee `docs/context/` y compáralo con el código real (package.json, estructura de `apps/` y `packages/`, `schema.prisma`, CI, ADRs).
2. Corrige lo desactualizado. Lo que no puedas confirmar en el código márcalo `⚠️ Supuesto`.
3. Agrega a `DEBT.md` la deuda técnica nueva que encuentres (con `archivo:línea`).
4. No cambies código. Muestra un resumen de lo que cambiaste en cada archivo.
