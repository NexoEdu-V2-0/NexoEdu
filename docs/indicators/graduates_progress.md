# Avance de la campaña Graduados

| Campo | Valor |
|---|---|
| `metric_key` | `graduates_progress` |
| Pregunta que responde | De la promoción que se gradúa este año, ¿cuántos ya actualizaron sus datos como requisito de grado? |
| Lo ve | IA (su colegio, por grupo) · SA (distrito y por colegio) |
| Frecuencia | Diaria (cron de métricas). La campaña Graduados no cierra, así que se calcula todos los días. |
| Fuente | `tenant.students` (`status`, `grade_code`, `group_name`, `ready_to_graduate`, `graduated_at`) · `tenant.campaigns` (`system_key = 'GRADUATES'`) · `tenant.campaign_enrollments` |
| Población base | **Promoción del año** (ver fórmula) |
| Historias | Campaña HU-46 (Daniel) · calcula HU-53 · pinta HU-54, HU-55 |

## Fórmula en palabras

La **promoción del año** son los estudiantes marcados "por graduarse" (`ready_to_graduate = true`) que:

- siguen en grado 11 y activos, **o**
- ya se graduaron (`ALUMNI`) **en el mismo año** de la fecha de corte (año de `graduated_at` en Bogotá).

El segundo grupo está para que el indicador no se caiga a cero el día que el colegio gradúa: el rector quiere ver cómo cerró su promoción, no un tablero vacío.

De esa promoción se cuenta:

1. **En la promoción:** todos.
2. **Inscritos:** los que tienen inscripción en la campaña Graduados (`ENROLLED` o `UPDATED`).
3. **Actualizaron:** inscripción en `UPDATED`. Este es el requisito de grado cumplido.

## Categorías (`category`)

| Valor | Significa |
|---|---|
| `eligible` | En la promoción del año. |
| `enrolled` | Se inscribieron en Graduados. |
| `updated` | Cumplieron (actualizaron o confirmaron sus datos). |

"Faltan" = `eligible − updated`, calculado al leer.

## Cortes (`dimension_key`)

| `dimension_key` | `dimension_value` | Colegio | Distrito |
|---|---|---|---|
| `all` | `all` | Sí | Sí |
| `group` | `group_name` (por ejemplo `11A`) o `unknown` | Sí | No (los grupos no se comparan entre colegios) |
| `locality` | `locality_id` de residencia o `unknown` | Sí | Sí |

## Pseudo-SQL (un colegio)

```sql
WITH grad_campaign AS (
  SELECT id FROM campaigns WHERE system_key = 'GRADUATES'
),
cohort AS (
  SELECT s.id,
         COALESCE(s.group_name, 'unknown')            AS grp,
         COALESCE(s.locality_id::text, 'unknown')     AS locality
  FROM students s
  WHERE s.ready_to_graduate = true
    AND (
      (s.status = 'ACTIVE' AND s.grade_code = '11')
      OR (s.status = 'ALUMNI'
          AND EXTRACT(YEAR FROM s.graduated_at AT TIME ZONE 'America/Bogota')
            = EXTRACT(YEAR FROM :metric_date))
    )
),
tagged AS (
  -- Una fila por estudiante de la promoción con las etapas que cumple
  SELECT c.*, e.status AS enrollment_status
  FROM cohort c
  LEFT JOIN campaign_enrollments e
    ON e.student_id = c.id
   AND e.campaign_origin = 'INSTITUTIONAL'
   AND e.campaign_id = (SELECT id FROM grad_campaign)
),
stages AS (
  SELECT 'eligible' AS category, grp, locality FROM tagged
  UNION ALL
  SELECT 'enrolled', grp, locality FROM tagged WHERE enrollment_status IS NOT NULL
  UNION ALL
  SELECT 'updated',  grp, locality FROM tagged WHERE enrollment_status = 'UPDATED'
)
SELECT k.category, 'all' AS dimension_key, 'all' AS dimension_value,
       COUNT(st.category) AS value
FROM (VALUES ('eligible'), ('enrolled'), ('updated')) AS k(category)
LEFT JOIN stages st ON st.category = k.category
GROUP BY k.category
UNION ALL
SELECT category, 'group',    grp,      COUNT(*) FROM stages GROUP BY category, grp
UNION ALL
SELECT category, 'locality', locality, COUNT(*) FROM stages GROUP BY category, locality;
```

Distrito: suma de `all` y `locality` de todos los colegios. Como cada colegio tiene su propia campaña Graduados (con su propio id), el distrito no usa el id de campaña: suma por categoría.

## Cómo se muestra

- **Tablero del colegio (IA):** barra de progreso grande "Graduados: 85 de 120 cumplieron (71 %)" con el número de los que faltan. Debajo, barras por grupo (11A, 11B…) para saber a qué director de grupo llamar. El botón "Ver quiénes faltan" lleva al seguimiento de HU-46 (esa lista es en vivo, no sale de esta tabla).
- **Tablero distrital (SA):** tarjeta "% de la promoción que cumplió" y columna "Graduados %" en la tabla de colegios.
- **Lectura:** "% cumplimiento" = `updated ÷ eligible`.

## Ojo con

- **Necesita que al graduar no se apague `ready_to_graduate`** (está en la lista del ERD del [README](README.md#qué-necesita-el-erd)). Si se apaga, los graduados de este año desaparecen de la promoción.
- El año es el calendario (enero a diciembre), que cuadra con el calendario A de Barranquilla, donde la graduación es a fin de año. Si algún colegio tuviera otro calendario, habría que revisarlo.
- La visibilidad de la campaña (solo grado 11 con el check) la decide `EligibilityService`; esta ficha repite el mismo filtro a propósito para la parte de activos. Si la regla de HU-46 cambia, se cambian las dos.
