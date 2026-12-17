# Plan de acción de NexoEdu v2 (Sprints 0 a 4)

Este es el plan de trabajo que orquesta **Habith (Scrum Master)**. Dice qué se construye en cada sprint, en qué orden, quién lo hace, qué deja listo para el siguiente sprint y cómo se revisa cada PR.

> Regla de oro: **nadie improvisa contratos.** Si una tabla, un endpoint, un tipo compartido o una variable de entorno no está en [`contratos.md`](contratos.md), se pregunta a Habith antes de crearla. Si hay que cambiar un contrato, se cambia primero en `contratos.md` (en el mismo PR) y Habith lo aprueba.

## Documentos

| Archivo | Para qué sirve |
|---|---|
| [`contratos.md`](contratos.md) | La fuente única de verdad que une los sprints: estructura de carpetas, tablas, endpoints, tipos compartidos, formato de errores, variables de entorno, ADR reservados. |
| [`sprint-0.md`](sprint-0.md) | Fundaciones (9 a 13 dic): reglas del repo, entorno local, ERD, esquema Core, catálogos, spike de Prisma, sistema de diseño. |
| [`sprint-1.md`](sprint-1.md) | Auth + multitenancy (14 a 20 dic): login, roles, contexto por petición, cliente Prisma por colegio, alta de colegios, pruebas de aislamiento. |
| [`sprint-2.md`](sprint-2.md) | Estudiantes + carga masiva (21 a 27 dic): activación, consentimiento, CRUD de estudiantes, plantilla, validación, inserción todo o nada, correo. |
| [`sprint-3.md`](sprint-3.md) | Campañas + graduados (28 dic a 3 ene): campañas, elegibilidad, inscripción, Graduados, historial, auditoría, métricas, notificaciones. |
| [`sprint-4.md`](sprint-4.md) | Tableros + release (4 a 9 ene, code freeze 6 ene): tableros, mapa, MFA, seguridad, backups, runbook Alcaldía, demo. |
| [`guia-frontend.md`](guia-frontend.md) | Guía corta para el front: cómo conecta cada pantalla con la API y el motivo de cada decisión de backend (sesión, errores, paginación, consentimiento, carga masiva, campañas, tableros). |
| [`mejoras-carga-masiva.md`](mejoras-carga-masiva.md) | Mejoras pendientes de la carga masiva tras medir 5.000 filas (front, invitaciones, plantilla). Temporal: cada dueño borra lo que termina y el archivo se borra cuando quede vacío. |
| [`agents/`](agents/) | Instrucciones en XML para la IA de cada persona, una por sprint. Es lo que cada quien le pasa a su asistente antes de empezar. |

## Cómo se usa

1. **Al iniciar el sprint**, cada persona abre su XML (`agents/sprint-N/<nombre>.xml`) junto con `agents/_common.xml` y se los da a su IA como contexto. Ahí está exactamente qué entregar, en qué orden, con qué contrato y qué no tocar.
2. **Cada tarea es un PR** contra `develop`, con rama `feat/<número-jira>-<slug>` y título `type(scope): summary [NEXOEDU-<n>]` (ver `CONTRIBUTING.md`).
3. **Revisión**: Habith revisa cada PR contra la sección *Criterios de revisión* de la tarea en el XML y en el `sprint-N.md`. Si no cumple el contrato, no entra.
4. **Al cerrar el sprint**, se verifica la sección *Entregables que consume el siguiente sprint* del `sprint-N.md`. Si algo falta, se decide en la retro si pasa al siguiente sprint o se recorta.
5. **Seguimiento**: el estado real vive en Jira (`NEXOEDU`). Habith compara Jira contra este plan al cierre de cada sprint.

## Equipo y foco

| Persona | Rol | Foco en el plan |
|---|---|---|
| Habith | Scrum Master, datos y analítica | Revisión de PRs, decisiones, indicadores, elegibilidad, seguridad de CI, backups, demo |
| Jorge | Datos y analítica, apoyo backend | ERD, spike Prisma, capa multitenant, carga masiva, métricas, pruebas |
| Oscar | Datos y analítica, apoyo frontend (S0-S1) y apoyo backend (S2-S4) | Semillas y datos demo, cliente de API y pantallas en S1; desde el 14 dic, back que descarga a Daniel (admins y edición de colegios, graduar, ocupación) y a Jorge (CSV, recordatorios); desde la noche del 14 dic, también de Habith: historial (HU-32), inserción todo o nada (HU-38) y notificaciones (HU-50) |
| José | Frontend | Sistema de diseño, layout y, desde el 14 dic, **todo** el frontend de S2 a S4 (admin, estudiante y superadmin) |
| Daniel | Backend | Esquema Core, autenticación, contexto de tenant, alta de colegios, estudiantes, campañas, runbook |

## Cómo encajan los sprints (cadena de entregables)

```
S0  ERD + esquema Core + catálogos + estrategia Prisma (ADR) + design system + paquete shared
 │
 ▼
S1  Auth (JWT + refresh) ─► Guards de rol ─► RequestContext (usuario, colegio, correlationId)
    Esquema tenant + runner ─► TenantPrismaFactory ─► Alta de colegio (provisioning)
    Cliente de API + login + layout por rol ─► Lista/detalle de colegios
    Pruebas de aislamiento A/B en CI  ══ "prueba vertical con dos colegios" (PDF)
 │
 ▼
S2  Correo (Brevo/Mailpit) + Redis ─► Activación de cuenta ─► Consentimiento
    Estudiantes (crear, listar, editar, perfil) + historial de cambios + semáforo
    Plantilla ─► Validación previa ─► Inserción todo o nada ─► Pantalla de carga
    ADR de campañas distritales/institucionales + roles mínimos de BD
 │
 ▼
S3  Campañas (CRUD) + elegibilidad SQL ─► Mis campañas + inscripción ─► correo de confirmación
    Campaña Graduados + graduar estudiantes + ocupación de egresados
    Auditoría completa, colas BullMQ, notificaciones, alertas, métricas agregadas + endpoints de lectura
    Datos demo (2 colegios, ~200 estudiantes c/u)
 │
 ▼
S4  Tableros admin y distrital + mapa + exportar  (solo leen tablas de métricas de S3)
    MFA superadmin, acceso contextual, logs estructurados, revisión OWASP
    Backups probados, runbook + hardening Alcaldía, demo y pitch
```

## Adelantos y ajustes que hace este plan frente a Jira

Para que no haya huecos entre sprints, el plan **adelanta** piezas pequeñas que otras historias necesitan antes. Ninguna cambia el alcance; solo el orden. Se reflejan como subtareas en Jira.

| Pieza | En Jira estaba en | Se hace en | Por qué |
|---|---|---|---|
| `RequestContext` con `correlationId` (base de HU-67) | S4 | S1 (HU-18) | La auditoría (S1/S3) y las alertas (S3) necesitan el `correlationId`. |
| `AuditService.log()` mínimo (base de HU-16) | S3 | S1 (HU-12) | El login y el alta de colegio ya son acciones sensibles en S1. |
| Interfaz `MailService` con adaptador de consola (base de HU-49) | S2 | S1 (HU-22) | El alta de colegio invita al admin en S1. |
| Tabla `data_change_history` y función de diff (base de HU-32) | S3 | S2 (HU-29) | Editar datos en S2 ya debe dejar historial. |
| Paso "crear campaña Graduados" en el provisioning | S1 (HU-22) | S1 como paso vacío; en S3 la crea la migración tenant (`INSERT … ON CONFLICT`) y se quita el paso (HU-46) | Las tablas de campañas nacen en S3. |
| Endpoints de lectura de indicadores | S4 (HU-54/55) | S3 (HU-53) | En S4 el front solo pinta; el backend ya está listo y probado. |
| Paquete `packages/shared` | S1 (HU-60) | S0 (esqueleto, Oscar) | Todos los PR desde S1 importan tipos de ahí. |
| ESLint + Prettier + pruebas base (Jest al inicio; Vitest desde el 10 dic) | sin historia | S0 (HU-03) | El CI corre `lint` y `test`; hoy no hay nada configurado. |

### Reasignaciones (aprobadas por Habith el 9 dic)

Con la asignación de Jira, Daniel y Jorge quedan con ~20 puntos por sprint y José y Oscar con 3 a 9. El plan reparte así (el detalle está en la tabla "Reparto" de cada sprint):

| Sprint | Cambio | Motivo |
|---|---|---|
| S1 | HU-72 (modelo de amenazas, documento) pasa de Jorge a **Habith**; front de HU-22 a **Oscar**; back de HU-23 a **Daniel** | Cada quien en su capa; Habith lidera seguridad. |
| S2 | Fronts de HU-14, HU-27, HU-29 a **José**; front de HU-31 a **Oscar**; back de HU-24 y HU-30 a **Daniel** (front a Oscar) | Oscar es apoyo de frontend, no de backend. |
| S2 | Base de HU-32 (tabla de historial y función pura de diff) se adelanta y la hace **Habith**; HU-73 (roles de BD, SQL) pasa a **Habith** | Modelado de datos y SQL: trabajo de ingeniería de datos. |
| S3 | Back de HU-44 (inscripción) y de HU-47 (conteos de seguimiento) a **Habith**, junto a la elegibilidad | Son consultas de datos sobre la misma lógica. |
| S3 | Back de HU-15 y HU-35 a **Daniel**/**Jorge**; HU-50 (back), HU-74 y el endpoint de HU-32 a **Jorge**; fronts de HU-15, 35, 47, 50 (campana) a **Oscar** | Oscar queda en datos (HU-09) y frontend. |
| S3 | Fronts de HU-16, 25, 32, 34, 39, 43, 44, 46 a **José** | Cada quien en su capa. |
| S4 | HU-21 (back) pasa de Daniel a **Jorge**; HU-75 queda con **Daniel** | Equilibrar el último sprint. |

### Reparto S2-S4 (aprobado por Habith el 14 dic)

Todo el frontend de S2 a S4 pasa a José. Jorge, Oscar y Habith toman el resto según su rol y descargan a Daniel. Las cadenas de HU que dependen una de otra no se parten, salvo que el corte sea limpio (la HU siguiente arranca sobre algo ya mergeado y no espera a nadie). Esta tabla reemplaza lo que diga en contrario la tabla del 9 dic.

| Sprint | HU | De → a | Por qué el corte es limpio |
|---|---|---|---|
| S2 | HU-14F, HU-31F (con la pantalla del admin para la política), HU-30F, HU-24F | Oscar → **José** | Todo el frontend es de José. |
| S2 | HU-24 (back) | Daniel → **Oscar** | Va en el módulo `tenants`, fuera de la cadena de estudiantes. |
| S2 | HU-38 | Daniel → Habith → Oscar → **Jorge** (16 dic) | Arranca desde su propio lote `VALID` (HU-37) y usa `PublicIdentityWriter` y el `recordChanges` de Oscar (T2.4), los dos ya en `develop`. Pasa a Jorge para adelantar la carga masiva. |
| S2 y S3 | HU-32 completa (base T2.4 en S2, endpoint T3.17 en S3) | Habith → **Oscar** | La HU pasa entera, con su base y su endpoint. La base no espera a nadie (solo a HU-77 el lunes 21). |
| S3 | HU-15F, HU-16F, HU-35F, HU-44F, HU-50F, HU-25F | Oscar → **José** | Todo el frontend es de José. |
| S3 | HU-25 (back) | Daniel → **Oscar** | Sigue en `tenants` después de HU-24. |
| S3 | HU-34 → HU-35 (back, juntas) | Daniel → **Oscar** | La cadena pasa entera; arranca desde el módulo `students` de S2. Datos de egresados (`alumni_occupation`). |
| S3 | HU-50 (back) | Habith → **Oscar** | Módulo nuevo (`notifications`); no depende de nada de Habith. Daniel y Jorge solo llaman a `NotificationsService`. |
| S4 | HU-55, HU-56, HU-17F | Oscar → **José** | Todo el frontend es de José (Habith aceptó su carga de 21 puntos). |
| S4 | HU-17 (back) | Daniel → **Jorge** | Seguridad; el módulo auth ya está estable. |
| S4 | HU-57 (CSV) y HU-51 | Jorge → **Oscar** | Leen servicios ya exportados (indicadores, elegibilidad, correo). |

**No cambian:** Daniel sigue con HU-31 y la cadena HU-27 → 28 → 29 (S2), la de campañas T3.1 → HU-43 → 46 → 45 y HU-15 (S3), y HU-75 → HU-66 (S4). Jorge sigue con sus cadenas (HU-77, 49, 37 en S2; HU-16, 39, 53, 74, 76 en S3; HU-21, 67, 64 en S4). Dónde entrega cada uno y desde dónde arranca el siguiente está en la sección "Traspasos" de cada `sprint-N.md`.

**Ajuste de la noche del 14 dic (Habith):** para que Habith tenga tiempo de Scrum Master, HU-38, HU-32 (base y endpoint) y HU-50 pasan de Habith a Oscar (filas de arriba). Habith se queda con HU-33, HU-36, HU-41 y HU-73 en S2 (casi todas hechas), con la cadena HU-42 → HU-44 → HU-47 en S3, que no se parte, y con HU-69, HU-65 y HU-68 en S4. Puntos por sprint (S2/S3/S4): Habith 2/13/8 pendientes y Oscar 7/12/5 (más la base de HU-32, que no tiene puntos propios).

**Aprobado por Habith (9 dic):** reparto equilibrado respetando el rol de cada uno. Backend lo hacen Daniel y Jorge; Habith toma lo que es SQL, datos y seguridad documental; Oscar, datos y frontend; José, frontend.

## Reglas que aplican a todo (resumen; el detalle está en `agents/_common.xml`)

- Código sencillo para un equipo junior, identificadores en inglés, **comentarios y documentación en español**, JSDoc en funciones públicas. Los comentarios deben sonar humanos (como los escribiría un compañero) y explicar el porqué, no repetir el código.
- Commits y títulos de PR **en inglés**, Conventional Commits. Sin marcas de IA (sin `Co-Authored-By`, sin "Generated with").
- Arquitectura (ADR 0003): Controller → Service → Repository; Prisma solo vía `CorePrismaService` o `TenantPrismaFactory`.
- Portabilidad (ADR 0002): todo por variables de entorno, PostgreSQL estándar, nada exclusivo de Supabase, Vercel o Render. Debe correr igual en `docker compose` y en los servidores de la Alcaldía.
- Seguridad: cada criterio OWASP de la historia es parte del DoD, no un extra.
