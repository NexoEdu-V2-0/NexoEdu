---
name: nx-implement
description: Ejecuta un plan aprobado de docs/plans/ delegando cada tarea a los subagentes coder y tester (Sonnet) y revisando cada resultado.
argument-hint: "docs/plans/NNN-slug.md"
disable-model-invocation: true
---
Vas a ejecutar el plan **$ARGUMENTS**.

1. Lee el plan. Si su estado no es `Aprobado`, detente y pide aprobación.
2. Crea o cambia a la rama `feat/NNN-slug` desde `main` actualizado (o `fix/`, `chore/` según el tipo del plan).
3. Por cada tarea pendiente, en orden:
   - Invoca al subagente indicado (`coder` o `tester`) **sin pasar `model`**, con este mensaje: ruta del plan, número de tarea y "lee CLAUDE.md y el plan antes de empezar".
   - Revisa su diff (`git show`) contra la tarea y las reglas de `CLAUDE.md`. Si algo está mal, vuelve a invocarlo con la corrección concreta (máximo 2 reintentos; luego detente y reporta).
   - Marca la tarea como hecha `[x]` en el plan, con el hash del commit.
4. Al final invoca a `tester` para los criterios de aceptación que falten y corre la verificación completa del plan.
5. Actualiza el estado del plan a `Implementado` y resume: tareas, commits, resultado de pruebas y dudas. Sugiere `/nx-review`.
No hagas push ni abras PR sin que la persona lo pida.
