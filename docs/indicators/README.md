# Fichas de indicadores (HU-52)

Este folder define **qué significa cada número** de los tableros antes de construirlos. Lo usan:

- **Jorge (HU-53, S3):** escribe una consulta por `metric_key` y llena las tablas de métricas.
- **José (HU-54) y Oscar (HU-55, S4):** pintan los tableros leyendo solo esas tablas.
- **Habith (HU-56, S4):** colorea el mapa de barrios con estos mismos datos.
- **Jorge (HU-05, ERD):** revisa la sección [Qué necesita el ERD](#qué-necesita-el-erd) para que los datos existan.

Si una ficha y el código no coinciden, manda la ficha (y se corrige el código o se actualiza la ficha en un PR con aprobación de Habith).

> **Decisión del 11 de diciembre de 2026 (Habith): las fichas se revisan al usarlas.** HU-52 se cerró sin la revisión previa con Jorge, José y Oscar que pedía el plan del Sprint 1, para no frenar el sprint. Esa revisión se hace al arrancar cada historia que usa las fichas: Jorge en HU-53 (S3) y José y Oscar en HU-54 y HU-55 (S4).
>
> - **Antes de escribir código**, quien toma la historia lee las fichas que le tocan y confirma que puede sacar o pintar cada número con las tablas y endpoints que existen.
> - **Si algo no cuadra** (un dato que no existe, una fórmula ambigua, un corte que el tablero no necesita), se arregla la ficha en un PR aparte con aprobación de Habith, **antes** del PR de la historia. No se resuelve solo en el código.
> - **Si aparece un problema con un indicador más adelante**, empieza por aquí: puede venir de una ficha que nadie revisó antes de implementarla.

## Índice

| `metric_key` | Indicador | Lo ve | Ficha |
|---|---|---|---|
| `students_total` | Estudiantes registrados | IA, SA | [students_total.md](students_total.md) |
| `students_by_status` | Estudiantes por estado | IA, SA | [students_by_status.md](students_by_status.md) |
| `freshness_by_light` | Semáforo de vigencia de datos | IA, SA | [freshness_by_light.md](freshness_by_light.md) |
| `campaign_participation` | Participación en campañas | IA, SA | [campaign_participation.md](campaign_participation.md) |
| `graduates_progress` | Avance de la campaña Graduados | IA, SA | [graduates_progress.md](graduates_progress.md) |
| `alumni_occupation` | Ocupación de egresados | IA, SA | [alumni_occupation.md](alumni_occupation.md) |

Bocetos de los dos tableros: [tableros.md](tableros.md).

IA = `INSTITUTION_ADMIN` (solo su colegio). SA = `SUPER_ADMIN` (distrito completo y comparación entre colegios).

---

## Cómo se guarda un indicador

Las métricas se guardan ya calculadas en dos tablas de `public` (`contratos.md §3.5`), y los tableros **solo leen de ahí**: nunca consultan los schemas de los colegios en vivo.

```
school_metrics_daily  (metric_date, tenant_id, metric_key, category, dimension_key, dimension_value, value)
district_metrics_daily(metric_date,            metric_key, category, dimension_key, dimension_value, value)
```

Cada fila responde a una pregunta así: *"el día `metric_date`, en el colegio `tenant_id`, el indicador `metric_key`, para el grupo `category`, cortado por `dimension_key = dimension_value`, vale `value`"*.

| Columna | Qué guarda | Ejemplo |
|---|---|---|
| `metric_date` | Fecha de corte, en **fecha de Bogotá** (`date`). | `2026-12-28` |
| `metric_key` | El indicador (una de las fichas). | `freshness_by_light` |
| `category` | El grupo **propio** del indicador: el color del semáforo, el estado, la etapa de la campaña. `all` si el indicador no se divide. | `RED` |
| `dimension_key` | Por qué se corta: `all`, `grade`, `gender`, `locality`, `neighborhood`, `campaign`, `group`, `graduation_year`. | `neighborhood` |
| `dimension_value` | El valor del corte, como texto. Ids de catálogo tal cual (`locality_id`, `neighborhood_id`, `grade_code`), uuid para campañas y colegios. `all` para el total. | `45` |
| `value` | Un **conteo** de estudiantes (`numeric`). | `37` |

Ejemplo: el colegio A tiene 37 estudiantes en rojo que viven en el barrio 45.

| metric_key | category | dimension_key | dimension_value | value |
|---|---|---|---|---|
| `freshness_by_light` | `RED` | `neighborhood` | `45` | 37 |
| `freshness_by_light` | `RED` | `all` | `all` | 210 |
| `freshness_by_light` | `GREEN` | `all` | `all` | 480 |

> **Por qué una columna `category` aparte.** Casi todos los indicadores tienen un grupo propio (verde/amarillo/rojo, activo/egresado, elegible/inscrito/actualizado) y además se quieren cortar por barrio o por grado. Con `category` cada fila sigue teniendo **un solo corte**, y la consulta del tablero es un `WHERE` sencillo. Sin ella habría que inventar llaves compuestas como `"neighborhood:light"`, que son más difíciles de leer y de validar.

## Reglas comunes a todas las fichas

1. **Solo se guardan conteos, nunca porcentajes.** El porcentaje se calcula al leer (en el endpoint). Así el distrito es la **suma** de los colegios y cuadra siempre; un promedio de porcentajes daría un número falso cuando los colegios tienen tamaños distintos.
2. **Fecha de Bogotá.** `metric_date` y cualquier "días desde…" se calculan con la fecha de `America/Bogota`, igual que `getFreshnessLight` (`contratos.md §7`).
3. **Población base.** Salvo que la ficha diga otra cosa, se cuentan los estudiantes con `status IN ('ACTIVE', 'ALUMNI')`. Los `INACTIVE` (trasladados o retirados) no cuentan, porque su dato ya no le toca a ese colegio.
4. **Valores faltantes.** Si un campo opcional del corte está vacío (por ejemplo, el grupo de un estudiante), la fila va con `dimension_value = 'unknown'`. El tablero muestra "Sin dato" para ese valor.
5. **Filas en cero.** La fila total (`dimension_key = 'all'`) se guarda siempre, aunque valga 0, para cada `category` de la ficha. Las filas por corte solo se guardan si `value > 0` (si no, habría 187 barrios en cero por colegio y día). Excepción: en `campaign_participation` cada campaña medida guarda sus filas aunque valgan 0, para que la serie de la campaña no tenga huecos (decisión de Habith, 22 dic).
6. **Recalcular es seguro.** Para un colegio y un día, el proceso borra primero sus filas y luego hace `upsert` de las nuevas y de la marca de agua, todo en una sola transacción (ADR 0014). Sin el borrado quedarían filas viejas de cortes que ya bajaron a 0. El distrito igual. Correrlo dos veces el mismo día deja el mismo resultado. No se rellenan días pasados: si un día falla, queda un hueco ([`contratos.md §3.5`](../plans/contratos.md)).
7. **Sin datos personales.** Las tablas de métricas solo tienen conteos y ids de catálogo, nunca nombres, documentos ni correos (Ley 1581). En el distrito, los conteos de 1 a 4 se muestran como "menos de 5" ([regla de conteos pequeños](#regla-de-conteos-pequeños)).
8. **Del colegio al distrito.** Primero se calcula `school_metrics_daily` para cada colegio `ACTIVE`; luego `district_metrics_daily` es la suma de las filas de colegio con las mismas llaves.
9. **Comparar colegios.** El distrito no repite un corte "por colegio": para la tabla de colegios del superadmin, el endpoint lee `school_metrics_daily` de todos los colegios (solo SA puede) y, si hace falta agrupar por la localidad **del colegio**, la obtiene al unir `public.tenants` con `public.neighborhoods` y, desde allí, con `public.localities`. Así no se guarda el mismo número dos veces.

## Si un colegio falla

El distrito se suma con las filas que haya ese día. Si el cálculo de un colegio falla y no tenía filas de la fecha, el distrito de ese día **sale sin él y el tablero no lo avisa**: los totales bajan y `activeSchools` cuenta uno menos. Queda un aviso en el log de la API con los colegios que faltaron. Para completarlo se corre de nuevo el cálculo el mismo día; los días pasados no se rellenan (regla 6). Lo mismo pasa con una campaña distrital ya cerrada: si los colegios guardan su corte final en días distintos, el último punto del distrito solo suma a los del último día.

## Frecuencia y cómo se corre

- **Una vez al día**, con el cron de la API (`@nestjs/schedule`). Según `contratos.md §9`, `METRICS_CRON` se configura con `0 5 * * *` en UTC, que corresponde a las 12:00 a. m. de Bogotá. Es el mismo `MetricsRunner.runForDate(date)` que llaman `pnpm --filter api metrics:run` y `POST /indicators/recalculate` (`sprint-3.md`, T3.13).
- En pruebas Render Free se duerme, así que antes de revisar un tablero o de la demo alguien corre el recálculo a mano.
- Cada ficha tiene su pseudo-SQL **para un colegio**. Las tablas del colegio van sin nombre de schema (el schema lo pone `tenantSql`); las de `public` van con `public.`. `:metric_date` es el parámetro de la fecha de corte. En el código real todo va con `$queryRaw` y plantilla etiquetada, nunca `$queryRawUnsafe`.

## Retención (decidido por Habith, 13 dic 2026)

Las filas **diarias se guardan siempre**, sin compactar ni borrar, por trazabilidad (la misma regla de `contratos.md §3`): así se puede ver qué pasó cualquier día, aunque sea de hace un año. En la Alcaldía (más de 150 colegios) son unas 300 filas por colegio y día, unos 20 millones de filas al año: es un volumen que PostgreSQL maneja bien con los índices por colegio y fecha. El filtro de 365 días del tablero lee esas filas diarias.

---

## Plantilla de ficha

Copiar en `docs/indicators/<metric_key>.md` y llenar todo. Si un campo no aplica, escribir "No aplica" y por qué.

```markdown
# <Nombre del indicador>

| Campo | Valor |
|---|---|
| `metric_key` | `<snake_case>` |
| Pregunta que responde | <una frase, como la haría el rector o la Secretaría> |
| Lo ve | IA (su colegio) / SA (distrito) |
| Frecuencia | Diaria (cron de métricas) |
| Fuente | <tablas y columnas> |
| Población base | <a quién se cuenta> |
| Historias | <quién lo calcula y quién lo pinta> |

## Fórmula en palabras

<Cómo se calcula, en lenguaje de cualquier persona del equipo.>

## Categorías (`category`)

| Valor | Significa |
|---|---|

## Cortes (`dimension_key`)

| `dimension_key` | `dimension_value` | Colegio | Distrito |
|---|---|---|---|
| `all` | `all` | Sí | Sí |

## Pseudo-SQL (un colegio)

<consulta>

## Cómo se muestra

- **Tablero del colegio (IA):** <tarjeta, barra, dona…>
- **Tablero distrital (SA):** <…>
- **Lectura:** <porcentajes o derivados que calcula el endpoint>

## Ojo con

<Casos borde, decisiones tomadas y preguntas abiertas.>
```

---

## Qué necesita el ERD

Lista para la revisión del ERD (HU-05, Jorge). Casi todo ya está en `contratos.md §3.2` y `§3.3`; aquí queda lo que las fichas **asumen** y que no puede perderse en el diagrama.

**Tablas de métricas (`public`, S3)**

1. `school_metrics_daily` y `district_metrics_daily` con la columna **`category`** (varchar, no nula, `'all'` por defecto) además de las de `contratos.md §3.5`. Llave única: `(metric_date, tenant_id, metric_key, category, dimension_key, dimension_value)` en la de colegio y lo mismo sin `tenant_id` en la distrital. Ninguna columna de la llave es nula (por eso `'all'` y `'unknown'` en lugar de `NULL`: en Postgres dos `NULL` no chocan en un `UNIQUE`).
2. Índices para lo que leen los tableros: `(tenant_id, metric_key, metric_date)` y `(metric_key, metric_date)`.
3. `school_metrics_daily.tenant_id` con FK a `public.tenants`: las dos tablas viven en `public`, así que aquí sí hay FK (la regla de "sin FK" es solo entre schemas).

**`tenant.students`**

4. `status` (`ACTIVE`, `ALUMNI`, `INACTIVE`), `grade_code`, `group_name` (opcional), `gender_code`, `locality_id` y `neighborhood_id` (ambos obligatorios y de **residencia** del estudiante, según `contratos.md §3.3`).
5. `data_updated_at` (`timestamptz`, nulo = nunca actualizó). Alimenta el semáforo.
6. `ready_to_graduate` (bool) y `graduated_at` (`timestamptz`). **Al graduar no se apaga `ready_to_graduate`**: `graduates_progress` lo usa para seguir contando a la promoción después de que pasa a egresado.
7. `occupation_status` (nulo mientras el egresado no responda), `study_since`, `work_since`.

**Campañas (S3)**

8. `tenant.campaigns` con `system_key` (`'GRADUATES'` para la de Graduados), `status`, `starts_at`, `ends_at` y los criterios de `§3.4`. `public.district_campaigns` igual, más `scope`.
9. `tenant.campaign_enrollments` con `campaign_origin`, `campaign_id`, `status` (`ENROLLED`, `UPDATED`), `enrolled_at`, `updated_at`.

**Catálogos y colegios (`public`)**

10. `tenants.neighborhood_id` (ubicación del **colegio**, NOT NULL). La localidad del colegio se obtiene uniendo `tenants` → `neighborhoods` → `localities`. La residencia del estudiante sigue usando `students.locality_id` y `students.neighborhood_id`, que se mantienen independientes.
11. `neighborhoods.code` estable, para cruzarlo con el GeoJSON del mapa (HU-56).

## Decisiones tomadas (Habith, 9 dic)

1. **Localidad y barrio = residencia del estudiante.** Los cortes `locality` y `neighborhood` usan `students.locality_id`/`neighborhood_id`, porque muestran dónde vive la población y es lo que tiene sentido pintar en el mapa de barrios. Un estudiante puede vivir en Suroriente y estudiar en Riomar: si usáramos la ubicación del colegio, cada colegio caería en un solo punto del mapa y los barrios sin colegio quedarían vacíos. La localidad del colegio solo se usa al comparar colegios (regla 9).
2. **La precarga cuenta como actualización.** Cuando el colegio crea o carga a un estudiante, `data_updated_at = now()` (como ya dice `sprint-2.md`, T2.7) y el estudiante arranca en verde. El colegio responde por los datos que carga, y así no complicamos el flujo. Consecuencia que hay que tener presente al leer el tablero: el primer mes después de una carga masiva, el semáforo sale muy verde; el número empieza a decir algo cuando pasan los 90 días.
3. **Conteos pequeños se muestran como "menos de 5"** en el tablero distrital y en el mapa. Ver la regla siguiente.

### Regla de conteos pequeños

En el tablero distrital, el mapa y sus CSV, cualquier conteo **entre 1 y 4** se muestra como **"menos de 5"** (y el porcentaje que depende de él, como "—"). El 0 se muestra como 0.

**Por qué:** casi todos nuestros datos son de menores de edad (Ley 1581 de 2012, art. 7, que da protección reforzada a los datos de niños, niñas y adolescentes). Aunque el tablero no muestre nombres, un número muy pequeño en un corte muy fino identifica a la persona. Por ejemplo, si el tablero dice "Barrio X · ni estudia ni trabaja: 1", cualquiera que conozca a los egresados de ese barrio sabe de quién se trata, y nos enteramos de algo que esa persona no autorizó publicar. Las entidades de estadística oficial (el DANE en Colombia, por ejemplo) no publican celdas con conteos tan pequeños por la misma razón. Para nosotros cuesta poco: es una regla de pantalla.

**Cómo se aplica:**

- Solo en lo que se **muestra**. Las tablas de métricas guardan el número real, así las sumas del distrito cuadran y HU-53 se puede validar contra el cálculo manual.
- La aplica el endpoint distrital (HU-53) antes de responder, no el front, para que el número real nunca llegue al navegador.
- No aplica al tablero del colegio: el admin ya puede ver a sus estudiantes uno por uno, así que esconderle un conteo no protege nada.
- 5 es el umbral propuesto; si la Alcaldía pide otro, solo cambia una constante.

## Preguntas abiertas

1. ~~**Retención**~~: cerrada, las filas diarias se guardan siempre (arriba).

## Indicadores que no están en el mínimo (para decidir)

Salen gratis de los mismos datos y serían útiles para el pitch, pero no se construyen sin aprobación de Habith:

- `accounts_activated`: estudiantes que ya activaron su cuenta (`public.users.status = 'ACTIVE'`). Mide si la precarga + activación por correo está funcionando.
- `consent_coverage`: estudiantes con consentimiento vigente, por quién lo dio (estudiante o acudiente).
