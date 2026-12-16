# Cómo contribuir a NexoEdu

## Equipo

| Persona | Rol principal | Apoya en |
|---------|---------------|----------|
| Habith | Scrum Master, ingeniería de datos y analítica | |
| Jorge | Ingeniería de datos y analítica | Backend |
| Oscar | Ingeniería de datos y analítica | Frontend |
| José | Frontend | |
| Daniel | Backend | |

## Ceremonias

- **Daily**: todos los días a las 8:00, 15 minutos. Qué hice, qué haré y qué me bloquea.
- Los sprints, sus tickets y su planeación viven en Jira (proyecto `NEXOEDU`).

## Definición de terminado

Una historia está terminada cuando **todo funciona**. En la práctica:

- Cumple lo que pide el ticket de Jira y se probó a mano.
- El CI está en verde (lint, typecheck, tests y build).
- Tiene al menos una aprobación en el PR y está mergeada en `develop`.
- No rompe nada que ya funcionaba.

## Ramas

| Rama | Para qué |
|------|----------|
| `main` | Lo que está en producción. Solo recibe merges desde `develop` (o un `hotfix/`). |
| `develop` | Integración del sprint. Todas las ramas de trabajo salen de aquí y vuelven aquí. |
| `feat/NNN-slug` | Funcionalidad nueva. `NNN` es el número del ticket de Jira. Ej: `feat/12-login-page`. |
| `fix/NNN-slug` | Corrección de un error. |
| `chore/slug`, `docs/slug`, `ci/slug` | Mantenimiento, documentación o pipeline. |
| `hotfix/slug` | Urgencia en producción: sale de `main` y vuelve a `main` y a `develop`. |

Nadie hace push directo a `main` ni a `develop`: todo entra por pull request.

> Después de clonar o de cambiar packages/shared, corre una vez pnpm --filter @nexoedu/shared build.


## Commits

Usamos [Conventional Commits](https://www.conventionalcommits.org/), siempre en inglés:

```
type(scope): short summary in lowercase [NEXOEDU-12]
```

- **type**: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- **scope** (opcional): `web`, `api`, `shared`, `data`, `ci`...
- **[NEXOEDU-12]** (opcional): clave del ticket de Jira, como referencia.

Ejemplos:

```
feat(web): add tenant selector to login [NEXOEDU-12]
fix(api): return 404 when school does not exist [NEXOEDU-31]
chore: bump vite to 8.x
```

### Sin marcas de IA

Puedes usar la IA que quieras para trabajar, pero **el commit y el PR los firmas tú**. En ninguna parte del repo puede aparecer una IA como autora o coautora:

- El autor del commit eres tú. Revisa una vez `git config user.name` y `git config user.email`; nunca `Claude` ni `noreply@anthropic.com`.
- Nada de `Co-Authored-By: Claude …` (ni de otra IA), "Generated with …", enlaces de sesión o firmas de herramientas en commits, títulos o descripciones de PR, comentarios ni código.
- Claude Code ya viene configurado para no agregarlas (`.claude/settings.json`). Si usas otra herramienta, apaga su opción de atribución.
- El check **No AI marks** del CI falla si algún commit del PR las trae. Para arreglarlo, corrige tus commits (`git commit --amend --reset-author` y borra la línea del mensaje, o `git rebase -i` si son varios) y sube con `git push --force-with-lease` a **tu** rama.

## Pull requests

1. Crea tu rama desde `develop` actualizado.
2. Abre el PR contra `develop` y llena la plantilla.
3. El **título del PR** sigue el mismo formato de commit; el CI lo valida. Al hacer merge, el título se convierte en el commit final.
4. Requisitos para mergear:
   - 1 aprobación como mínimo (no vale la tuya).
   - CI en verde: lint, typecheck, tests, build, título del PR y sin marcas de IA.
   - Todas las conversaciones resueltas.
   - La rama al día con `develop`.
5. Solo se permite **squash merge**; la rama se borra sola después del merge.
6. PRs pequeños: si pasa de ~1000 líneas, considera dividirlo.

## Releases

Al cerrar un sprint se abre un PR de `develop` a `main` con título `chore(release): sprint N`.

## Revisiones

- Revisa en menos de 24 horas hábiles cuando te asignen.
- Comenta con propuestas concretas; usa "Request changes" solo si algo bloquea el merge.
- **Nunca un `PrismaClient` suelto.** Si un PR crea `new PrismaClient()` o importa `PrismaClient` de `src/generated/` fuera de `src/core/prisma` o `src/tenant-platform`, pide cambios. Los datos de `public` van por `CorePrismaService` y los de un colegio por `TenantPrismaFactory.forCurrentTenant()` (`forSchema()` solo en provisioning, runner, métricas y pruebas). Un cliente suelto se salta la caché de conexiones y, peor, puede terminar consultando el schema de otro colegio. ESLint ya lo bloquea dentro de `src/`, pero los scripts y las pruebas se revisan a ojo.
- El nombre de un schema en SQL crudo solo entra con `tenantSql(schemaName)`, nunca armando el texto a mano.
- **Todo PR que toque datos de un colegio agrega su caso en `apps/api/test/isolation.e2e-spec.ts`.** Por ejemplo, un endpoint nuevo de estudiantes o campañas prueba que el admin de A no ve ni modifica lo de B (404, no 403). Para armarlo usa los helpers de `apps/api/test/helpers/` (`createSchoolWithAdmin`, `createStudent`, `loginAs`). Si el PR no trae su caso, pide cambios.
