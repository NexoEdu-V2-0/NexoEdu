# Estudiantes por estado

| Campo | Valor |
|---|---|
| `metric_key` | `students_by_status` |
| Pregunta que responde | ¿Cuántos son estudiantes activos, cuántos egresados y cuántos ya no están en el colegio? |
| Lo ve | IA (su colegio) · SA (distrito, por colegio y localidad) |
| Frecuencia | Diaria (cron de métricas) |
| Fuente | `tenant.students` (`status`, `locality_id`, `neighborhood_id`) |
| Población base | **Todos** los registros del colegio, incluidos los `INACTIVE` (es la única ficha que los cuenta) |
| Historias | Calcula HU-53 (Jorge) · pinta HU-54 (José) y HU-55 (Oscar) |

## Fórmula en palabras

Se cuentan los registros del colegio agrupados por su estado. A diferencia del resto de fichas, aquí sí entran los inactivos, porque el colegio necesita saber cuántos registros tiene "dormidos" (trasladados o retirados).

## Categorías (`category`)

| Valor | Significa |
|---|---|
| `ACTIVE` | Estudiante matriculado. |
| `ALUMNI` | Egresado (estado, no rol: ADR 0004). |
| `INACTIVE` | Trasladado a otro colegio o retirado. Sus datos se conservan. |

## Cortes (`dimension_key`)

| `dimension_key` | `dimension_value` | Colegio | Distrito |
|---|---|---|---|
| `all` | `all` | Sí | Sí |
| `locality` | `locality_id` de residencia o `unknown` | Sí | Sí |
| `neighborhood` | `neighborhood_id` de residencia o `unknown` | Sí | Sí |

## Pseudo-SQL (un colegio)

```sql
WITH base AS (
  SELECT
    status::text                               AS category,
    COALESCE(locality_id::text, 'unknown')     AS locality,
    COALESCE(neighborhood_id::text, 'unknown') AS neighborhood
  FROM students
)
-- El total va para los tres estados aunque alguno esté en 0 (regla 5 del README)
SELECT s.category, 'all' AS dimension_key, 'all' AS dimension_value,
       COUNT(b.category) AS value
FROM (VALUES ('ACTIVE'), ('ALUMNI'), ('INACTIVE')) AS s(category)
LEFT JOIN base b ON b.category = s.category
GROUP BY s.category
UNION ALL
SELECT category, 'locality',     locality,     COUNT(*) FROM base GROUP BY category, locality
UNION ALL
SELECT category, 'neighborhood', neighborhood, COUNT(*) FROM base GROUP BY category, neighborhood;
```

Distrito: suma por llave, igual que `students_total`.

## Cómo se muestra

- **Tablero del colegio (IA):** dentro de la tarjeta "Estudiantes" se muestra "de ellos, N egresados". Los inactivos no se pintan en el tablero; quedan en el CSV (HU-57).
- **Tablero distrital (SA):** barras apiladas por localidad (activos y egresados). Columna "Egresados" en la tabla de colegios.
- **Lectura:** "% egresados" = `ALUMNI ÷ (ACTIVE + ALUMNI)`.

## Ojo con

- `ACTIVE + ALUMNI` de esta ficha tiene que dar exactamente `students_total` (corte `all`). Es una buena prueba automática para HU-53.
- Un traslado deja al estudiante `INACTIVE` en el colegio viejo y `ACTIVE` en el nuevo (`contratos.md §3.2.1`): en el distrito esa persona aparece dos veces en esta ficha, una como inactiva. Por eso los totales del distrito se toman de `students_total`, que no cuenta inactivos.
