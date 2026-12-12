## Qué cambia

<!-- Resumen corto del cambio y por qué. -->

## Ticket de Jira

<!-- Ej: NEXOEDU-12. El título del PR debe ser: type(scope): summary [NEXOEDU-12] -->

## Tipo de cambio

- [ ] feat: nueva funcionalidad
- [ ] fix: corrección de error
- [ ] refactor / chore / docs / test / ci

## Cómo probarlo

<!-- Pasos para que quien revise pueda validarlo. -->

## Capturas (si aplica)

## Checklist

- [ ] La rama sale de `develop` y sigue el formato `feat/NNN-slug`, `fix/NNN-slug` o `chore/slug`
- [ ] El CI pasa (lint, typecheck, tests y build)
- [ ] Agregué o actualicé tests cuando aplica
- [ ] Actualicé la documentación si cambia algún comportamiento
- [ ] No hay secretos, credenciales ni `.env` en el diff
- [ ] Los commits y este PR no traen marcas de IA (el autor soy yo, sin `Co-Authored-By` ni "Generated with…")

## Security checklist

<!-- Revisa cada punto antes de pedir revisión. Si no aplica, márcalo igual y explica en "Qué cambia". -->

- [ ] New endpoints have a role guard and check that the resource belongs to the user or their school
- [ ] If it touches school data, I added its case to the isolation suite (HU-20)
- [ ] All client input goes through a validated DTO
- [ ] No `$queryRawUnsafe`, no `dangerouslySetInnerHTML`, no string-built SQL
- [ ] Errors do not expose internal details, and on failure access is denied (fail closed)
- [ ] No personal data, tokens or passwords in logs
- [ ] New dependencies are maintained and have no security alerts
