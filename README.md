# NexoEdu v2

Plataforma distrital multitenant para la gestión y actualización de datos de estudiantes y egresados de las instituciones educativas, para la Alcaldía. Reescritura de [NexoEdu v1](https://github.com/NexoEDU-Capstone-Project/NexoEdu).

- Arquitectura y stack: [`docs/context/`](docs/context/)
- Decisiones (ADR): [`docs/decisions/`](docs/decisions/)
- Planes de cambio: [`docs/plans/`](docs/plans/)

## Trabajo con Claude Code
Opus planifica y revisa; los subagentes `coder` y `tester` (Sonnet) implementan. Ver [`CLAUDE.md`](CLAUDE.md).

```
/nx-plan "<cambio>"  →  aprobar  →  /nx-implement docs/plans/NNN-slug.md  →  /nx-review
/nx-decide "<decisión>"     /nx-context
```

Configuración personal (no va a git): `CLAUDE.local.md`, `.claude/settings.local.json`, `~/.claude/CLAUDE.md`.
