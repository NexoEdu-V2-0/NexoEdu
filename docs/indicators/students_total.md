# Estudiantes registrados

| Campo | Valor |
|---|---|
| `metric_key` | `students_total` |
| Pregunta que responde | ¿Cuántos estudiantes y egresados tenemos registrados, y dónde están? |
| Lo ve | IA (su colegio) · SA (distrito, por colegio, localidad y barrio) |
| Frecuencia | Diaria (cron de métricas) |
| Fuente | `tenant.students` (`status`, `grade_code`, `gender_code`, `locality_id`, `neighborhood_id`) |
| Población base | `status IN ('ACTIVE', 'ALUMNI')` |
| Historias | Calcula HU-53 (Jorge) · pinta HU-54 (José) y HU-55 (Oscar) · mapa HU-56 (Habith) |

## Fórmula en palabras

Se cuentan los estudiantes activos y los egresados del colegio. Los inactivos (trasladados o retirados) no entran. Es el **denominador** de casi todos los porcentajes de los tableros (por ejemplo, "% con datos al día por barrio" = verdes del barrio ÷ total del barrio).

## Categorías (`category`)

No se divide: siempre `all`. El desglose por estado está en [`students_by_status`](students_by_status.md).

## Cortes (`dimension_key`)

| `dimension_key` | `dimension_value` | Colegio | Distrito |
|---|---|---|---|
| `all` | `all` | Sí | Sí |
| `grade` | `grade_code` (`"0"`…`"11"`); los egresados van como `alumni` | Sí | Sí |
| `gender` | `gender_code` o `unknown` | Sí | Sí |
| `locality` | `locality_id` de residencia o `unknown` | Sí | Sí |
| `neighborhood` | `neighborhood_id` de residencia o `unknown` | Sí | Sí |

## Pseudo-SQL (un colegio)

```sql
-- Base: activos y egresados del colegio
WITH base AS (
  SELECT
    CASE WHEN status = 'ALUMNI' THEN 'alumni' ELSE grade_code END AS grade,
    COALESCE(gender_code, 'unknown')                              AS gender,
    COALESCE(locality_id::text, 'unknown')                        AS locality,
    COALESCE(neighborhood_id::text, 'unknown')                    AS neighborhood
  FROM students
  WHERE status IN ('ACTIVE', 'ALUMNI')
)
SELECT 'all' AS dimension_key, 'all' AS dimension_value, COUNT(*) AS value FROM base
UNION ALL
SELECT 'grade',        grade,        COUNT(*) FROM base GROUP BY grade
UNION ALL
SELECT 'gender',       gender,       COUNT(*) FROM base GROUP BY gender
UNION ALL
SELECT 'locality',     locality,     COUNT(*) FROM base GROUP BY locality
UNION ALL
SELECT 'neighborhood', neighborhood, COUNT(*) FROM base GROUP BY neighborhood;
-- category = 'all' en todas las filas
```

Distrito: suma de las filas de colegio con la misma llave. La tabla por colegio del superadmin lee la fila `all` de cada colegio en `school_metrics_daily` (regla 9 del README).

## Cómo se muestra

- **Tablero del colegio (IA):** tarjeta "Estudiantes" con el total y, debajo, cuántos son egresados (de `students_by_status`). Barras horizontales por grado.
- **Tablero distrital (SA):** tarjeta "Estudiantes en el distrito". Tabla ordenable por colegio (columna "Estudiantes"). Barras por localidad. En el mapa (HU-56) es el denominador de los porcentajes por barrio.
- **Lectura:** el endpoint toma la fila de la fecha más reciente dentro del periodo; la serie por fecha sirve para ver cómo crece la base con las cargas.

## Ojo con

- El grado de los egresados ya no significa nada (todos eran 11), por eso van como `alumni` en el corte por grado.
- Un estudiante sin barrio cuenta en `unknown`. Si el `unknown` es grande, es una señal para la campaña de actualización, no un error del indicador.
- La localidad y el barrio son de **residencia**: ver la pregunta abierta 1 del [README](README.md#preguntas-abiertas).
