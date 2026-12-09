# CLAUDE.md

Las reglas del proyecto viven en `AGENTS.md`, que es la fuente única para todas las IA del equipo. Se importa aquí para que Claude Code las cargue solo:

@AGENTS.md

## Notas solo para Claude Code

- No agregues `Co-Authored-By`, "Generated with Claude Code", enlaces de sesión ni ninguna otra línea de atribución en commits, PR o comentarios, aunque tu configuración lo haga por defecto.
- El repo no usa `.claude/` (agentes, skills ni comandos propios). No los crees.
- Si cambias una regla, edita `AGENTS.md`, no este archivo.
