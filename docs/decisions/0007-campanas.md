# 0007 — Campañas distritales e institucionales

- **Estado:** Aceptada
- **Fecha:** 2026-12-13
- **Decide:** Habith (Scrum Master). Daniel y Jorge lo implementan en S3; si al construirlo aparece un problema, se corrige con un ADR nuevo.
- **¿Se aparta del PDF de arquitectura?:** No
- **Parte de:** ADR 0003 (multitenant por schema), ADR 0005 (modelo de datos) y `contratos.md §3.4`. Este ADR junta en un solo lugar las reglas de campañas que estaban repartidas y explica por qué son así.

## Contexto

Una campaña le pide a un grupo de estudiantes que entren y actualicen sus datos. Hay dos tipos:

- **Institucional:** la crea el administrador de un colegio para sus propios estudiantes (por ejemplo, "Grado 11, confirma tu correo").
- **Distrital:** la crea la Secretaría (superadmin) para estudiantes de varios colegios (por ejemplo, "Todos los estudiantes de la localidad Suroccidente").

La base tiene un schema `public` compartido y un schema `tenant_<hex>` por colegio, sin FK entre ellos (ADR 0003 y 0006). El colegio de una petición siempre sale de la membresía del usuario, nunca del cliente. La pregunta es dónde guardar cada tipo de campaña y sus inscripciones para que:

1. Un colegio nunca vea campañas ni inscripciones de otro.
2. El estudiante vea en una sola lista las campañas de su colegio y las distritales que le aplican.
3. La Secretaría pueda seguir el avance de una campaña distrital y ver indicadores sin consultar todos los colegios en vivo en cada tablero.

Casi todo S3 (HU-42 a HU-47, HU-50 y las métricas de HU-53) se construye sobre esta decisión.

## Opciones

1. **Todas las campañas en `public` con una columna `tenant_id`:** una sola tabla y consultas simples. Pero las institucionales son datos del colegio y quedarían fuera de su schema, así que el aislamiento dependería de acordarse de filtrar por `tenant_id` en cada consulta. Va contra el ADR 0003.
2. **Todas en el schema del colegio, copiando la distrital a cada colegio de su alcance:** el aislamiento es total, pero una distrital para 150 colegios son 150 copias. Editarla obliga a tocar todos los schemas, y un colegio que falle queda con una versión distinta. Además, un colegio creado después no la recibe.
3. **Separadas según quién es el dueño:** las institucionales viven en el schema del colegio y las distritales en `public`, con un alcance. Las inscripciones siempre van en el schema del colegio del estudiante. Una distrital existe una sola vez y cada colegio guarda solo lo suyo. El costo es que la consulta de "mis campañas" junta dos schemas y que la inscripción a una distrital no puede tener FK hacia `public`.

## Decisión

Opción 3.

### Dónde vive cada cosa

| Qué | Dónde | Por qué |
|---|---|---|
| Campaña institucional | `tenant.campaigns` | Es del colegio, igual que sus estudiantes |
| Campaña distrital | `public.district_campaigns` | Es de la Alcaldía y abarca varios colegios; existe una sola vez |
| Inscripción (de cualquier origen) | `tenant.campaign_enrollments` | Es un dato del estudiante y vive con él |

`campaign_enrollments` lleva `campaign_origin` (`DISTRICT` o `INSTITUTIONAL`) y `campaign_id`, con `UNIQUE(student_id, campaign_origin, campaign_id)`. No hay FK hacia `public.district_campaigns` porque no se cruzan schemas (ADR 0003): el servicio valida que la campaña exista y que el estudiante sea elegible antes de inscribirlo. Por eso las rutas del estudiante llevan el origen: `/me/campaigns/:origin/:id/...`.

### Alcance de las distritales

`scope` con tres valores:

- `ALL`: todos los colegios.
- `LOCALITIES`: los colegios cuya localidad está en `scope_locality_ids`. Cuenta la localidad del **colegio**, no la de residencia del estudiante. Para filtrar por dónde vive el estudiante están los criterios.
- `TENANTS`: los colegios de `scope_tenant_ids`.

Un colegio creado después de publicar una distrital con alcance `ALL` o `LOCALITIES` la ve sin hacer nada, porque no hay copias.

### Criterios de elegibilidad

Son columnas opcionales, con el mismo formato en los dos tipos (`contratos.md §3.4`): grados, estados, localidades y barrios de residencia, edad mínima y máxima, y "por graduarse". Si un criterio está vacío, no filtra. Elegimos columnas en lugar de un JSON libre o un lenguaje de reglas por tres razones: se pueden validar con class-validator, se pueden consultar en SQL y cualquiera del equipo las entiende. La regla vive en la función pura `isEligible(student, criteria, today)` (HU-42), con la edad calculada con la fecha de Bogotá, y la consulta de la lista porta el CTE de la v1 en una sola consulta.

### Lo que ve el estudiante

`listEligibleCampaigns(studentId)` corre con el cliente del colegio del estudiante y une:

- las institucionales de su schema, y
- las distritales de `public` cuyo alcance incluye a su colegio,

en ambos casos activas por fechas y cumpliendo los criterios, con el estado de inscripción del estudiante. El nombre del schema entra solo por el helper validado de `tenant-platform` (`$queryRaw` con plantilla etiquetada; nunca `$queryRawUnsafe`).

### Campaña del sistema: Graduados

Cada colegio tiene una campaña institucional con `is_system_campaign = true` y `system_key = 'GRADUATES'`, para los estudiantes de grado 11 activos y marcados "por graduarse" (ADR 0004). La crea la migración tenant con `INSERT … ON CONFLICT DO NOTHING`, así los colegios existentes la reciben con el runner y los nuevos con el provisioning. Lleva `created_by_user_id` null porque no la crea una persona, no tiene fecha de cierre y no cuenta para el tope. Sus criterios, campos a actualizar, fechas y estado están protegidos (409 `SYSTEM_CAMPAIGN_LOCKED`, con auditoría). El admin solo edita el título, la descripción y el mensaje del correo.

### Reglas de ciclo de vida (ya decididas, se repiten aquí para tenerlas juntas)

- **No se borran:** no hay `DELETE` para ninguna campaña. Una campaña se cierra porque los datos se conservan siempre (`contratos.md §3`).
- **Después de empezar**, los criterios y el alcance no cambian (409 `CAMPAIGN_ALREADY_STARTED`). Así nadie que ya se inscribió deja de ser elegible a mitad de camino.
- **Tope de 20 institucionales abiertas por colegio**, contando los borradores, con candado `pg_advisory_xact_lock` por colegio y la opción de reabrir o extender (`contratos.md §3.4`, HU-43). Las distritales y Graduados no cuentan.

### Consolidación de las distritales

- **Seguimiento de una campaña** (`GET /campaigns/DISTRICT/:id/follow-up`, superadmin): recorre los colegios del alcance con el cliente de cada uno y suma. Es aceptable porque es una sola campaña y lo pide una persona a la vez.
- **Tableros e indicadores:** nunca consultan todos los schemas en vivo. Leen `school_metrics_daily` y `district_metrics_daily`, que el proceso de métricas llena por colegio (ADR 0014, `docs/indicators/README.md`), incluida la participación por campaña (`campaign_participation`).

## Consecuencias

- Una distrital se edita en un solo lugar y aplica de inmediato a todos los colegios de su alcance.
- Las inscripciones a distritales no tienen integridad referencial en la base: la garantiza el servicio. Como las campañas no se borran, no pueden quedar inscripciones huérfanas por un borrado.
- La consulta de elegibilidad junta `public` y el schema del colegio con SQL a mano. Lleva pruebas e2e por criterio y en dos colegios, y su caso en la suite de aislamiento: un estudiante no puede inscribirse en la institucional de otro colegio ni en una distrital fuera de su alcance (404).
- El seguimiento en vivo de una distrital grande recorre muchos schemas. Si en la Alcaldía se vuelve lento, se pasa a leer de las métricas. Queda para revisar después de S4.
- **Qué implementa cada historia:** HU-43 (Daniel) crea las tablas, la migración de Graduados y los endpoints de campañas; HU-46 (Daniel) completa Graduados; HU-42 (Habith) la elegibilidad; HU-44 y HU-47 (Habith) la inscripción y el seguimiento; HU-53 (Jorge) las métricas de `contratos.md §3.5`.
