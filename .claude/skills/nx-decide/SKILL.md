---
name: nx-decide
description: Analiza una decisión de arquitectura de NexoEdu v2 con sus trade-offs y la registra como ADR en docs/decisions/.
argument-hint: "<pregunta o decisión>"
---
Decisión: **$ARGUMENTS**

1. Lee `docs/context/ARCHITECTURE.md`, los ADR existentes y la sección relevante del PDF de arquitectura (resumida en ARCHITECTURE.md).
2. Plantea 2 a 4 opciones reales. Para cada una: cómo funciona, pros, contras, riesgo, costo para un equipo de 5 con fecha límite del 10 de enero de 2027, y si se aparta del PDF.
3. Recomienda una y explica por qué. Si se aparta del PDF, dilo de forma explícita.
4. Pregunta a la persona antes de dar la decisión por tomada.
5. Una vez confirmada, escribe `docs/decisions/NNNN-slug.md` desde `_TEMPLATE.md` con estado `Aceptada` y actualiza `docs/context/` si cambia algo.
