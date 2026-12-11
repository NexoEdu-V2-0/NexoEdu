# Instrucciones para las IA del equipo

Las reglas generales ya las carga sola cualquier IA que abra el repo: están en [`AGENTS.md`](../../../AGENTS.md) (y `CLAUDE.md` lo importa para Claude Code). Si tu herramienta no lee `AGENTS.md` (por ejemplo, ChatGPT en el navegador), pásale `_common.xml`.

Para trabajar una tarea del sprint, cada persona le da a su asistente de IA (Claude, Copilot, Cursor, ChatGPT…) **dos archivos**:

1. [`_common.xml`](_common.xml): reglas que aplican a todo el proyecto (arquitectura, estilo, seguridad, git, qué no tocar).
2. `sprint-N/<tu-nombre>.xml`: tus tareas del sprint, en orden, con pasos, archivos, contratos, criterios de aceptación y qué no tocar.

**Antes de cada tarea, actualiza `develop`.** El plan y los contratos cambian mientras trabajamos, así que corre `git checkout develop && git pull` (o, si ya estás en tu rama, `git fetch origin && git rebase origin/develop`) antes de que la IA lea cualquier archivo. Si usas una IA fuera del repo, como ChatGPT en el navegador, descarga `_common.xml`, tu XML, `contratos.md` y `sprint-N.md` de la rama `develop` en GitHub justo antes de empezar. No reutilices los que subiste la semana pasada: pueden estar viejos.

Mensaje sugerido para empezar una tarea:

> Ya actualicé `develop` (`git checkout develop && git pull`). Lee `docs/plans/agents/_common.xml`, `docs/plans/agents/sprint-1/daniel.xml`, `docs/plans/contratos.md` y `docs/plans/sprint-1.md`. Vamos a hacer la tarea T1.3. Primero dime tu plan en pasos y qué archivos vas a tocar; no escribas código hasta que yo lo apruebe.

## Cómo se revisa

Habith revisa cada PR contra:

- el bloque `<acceptance>` de la tarea,
- el bloque `<review-checklist>` de `_common.xml`,
- los contratos de `docs/plans/contratos.md`.

Si un PR cambia un contrato sin actualizar `contratos.md`, o toca algo de `<do-not-touch>`, se devuelve.

## Si la IA propone algo distinto

Las IA tienden a "mejorar" cosas fuera de la tarea. No se acepta: si la IA sugiere otra librería, otra estructura u otro contrato, se pregunta a Habith en el canal del equipo antes de hacerlo.
