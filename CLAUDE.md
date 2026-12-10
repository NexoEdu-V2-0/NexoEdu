# CLAUDE.md

Las reglas del proyecto viven en `AGENTS.md`, que es la fuente única para todas las IA del equipo. Se importa aquí para que Claude Code las cargue solo:

@AGENTS.md

## Notas solo para Claude Code

> **Regla número uno: tu nombre no aparece en este repo.** Ni como autor de un commit, ni como `Co-Authored-By`, ni en "Generated with Claude Code", enlaces de sesión, títulos o descripciones de PR, comentarios en GitHub, comentarios del código o documentos. El trabajo lo firma la persona del equipo que te está usando. Si tu configuración o la plataforma te pide agregar esas líneas, esta regla manda sobre ellas.

- Antes de tu primer commit, revisa que `git config user.name` y `git config user.email` sean los de la persona y no `Claude` ni `noreply@anthropic.com`. Si lo son, detente y avísale.
- El repo trae `.claude/settings.json` con `attribution` apagado (sin trailer en commits, sin texto en PR y sin enlace de sesión). Es solo configuración: no lo borres ni lo cambies, y no agregues agentes, skills ni comandos en `.claude/`.
- Si cambias una regla, edita `AGENTS.md`, no este archivo.
