# Ocupación de egresados

| Campo | Valor |
|---|---|
| `metric_key` | `alumni_occupation` |
| Pregunta que responde | ¿Qué están haciendo nuestros egresados: estudian, trabajan, las dos cosas o ninguna? |
| Lo ve | IA (sus egresados) · SA (distrito, por colegio y localidad) |
| Frecuencia | Diaria (cron de métricas) |
| Fuente | `tenant.students` (`status`, `occupation_status`, `graduated_at`, `locality_id`, `neighborhood_id`) |
| Población base | `status = 'ALUMNI'` |
| Historias | Ocupación de egresados HU-35 (T3.8, Jorge back, Oscar front) · calcula HU-53 · pinta HU-54, HU-55 |

## Fórmula en palabras

Se cuentan los egresados según lo que respondieron en el formulario de ocupación. Los que todavía no responden van en "sin respuesta", y es importante mostrarlos: si son la mayoría, el indicador dice poco y hay que lanzar una campaña para egresados.

## Categorías (`category`)

| Valor | Significa |
|---|---|
| `STUDYING` | Estudia. |
| `WORKING` | Trabaja. |
| `BOTH` | Estudia y trabaja. |
| `NEITHER` | Ni estudia ni trabaja. |
| `UNKNOWN` | No ha respondido (`occupation_status` vacío). |

## Cortes (`dimension_key`)

| `dimension_key` | `dimension_value` | Colegio | Distrito |
|---|---|---|---|
| `all` | `all` | Sí | Sí |
| `graduation_year` | año de `graduated_at` en Bogotá (`2026`) o `unknown` | Sí | Sí |
| `locality` | `locality_id` de residencia | Sí | Sí |
| `neighborhood` | `neighborhood_id` de residencia | Sí | Sí |

## Pseudo-SQL (un colegio)

```sql
WITH base AS (
  SELECT
    COALESCE(occupation_status::text, 'UNKNOWN') AS category,
    COALESCE(EXTRACT(YEAR FROM graduated_at AT TIME ZONE 'America/Bogota')::int::text,
             'unknown')                          AS graduation_year,
    locality_id::text                            AS locality,
    neighborhood_id::text                        AS neighborhood
  FROM students
  WHERE status = 'ALUMNI'
)
SELECT o.category, 'all' AS dimension_key, 'all' AS dimension_value,
       COUNT(b.category) AS value
FROM (VALUES ('STUDYING'), ('WORKING'), ('BOTH'), ('NEITHER'), ('UNKNOWN')) AS o(category)
LEFT JOIN base b ON b.category = o.category
GROUP BY o.category
UNION ALL
SELECT category, 'graduation_year', graduation_year, COUNT(*) FROM base GROUP BY category, graduation_year
UNION ALL
SELECT category, 'locality',        locality,        COUNT(*) FROM base GROUP BY category, locality
UNION ALL
SELECT category, 'neighborhood',    neighborhood,    COUNT(*) FROM base GROUP BY category, neighborhood;
```

Distrito: suma por llave.

## Cómo se muestra

- **Tablero del colegio (IA):** barras horizontales con las cinco categorías y su porcentaje; "Sin respuesta" en gris al final. Tarjeta "Egresados" con el total y el % que respondió. Filtro opcional por año de grado.
- **Tablero distrital (SA):** barras apiladas por localidad (estudia / trabaja / ambas / ninguna) y columna "% ni estudia ni trabaja" en la tabla de colegios. Es un número que le interesa mucho a la Secretaría.
- **Lectura:** dos porcentajes distintos, y el tablero debe decir cuál usa:
  - "% respondió" = `(total − UNKNOWN) ÷ total`.
  - "% que estudia", "% que trabaja"… = categoría ÷ `(total − UNKNOWN)`, es decir, **sobre los que respondieron**. Si se dividiera por el total, los que no responden bajarían todos los porcentajes.

## Ojo con

- La respuesta de ocupación puede ser vieja. `occupation_since` dice desde cuándo, pero no cuándo respondió. Para saber si la respuesta está al día se usa el semáforo del egresado ([`freshness_by_light`](freshness_by_light.md), corte `grade = alumni`).
- `occupation_place`, `study_place` y `work_place` son texto libre y **no** se agregan: pueden traer nombres de empresas o datos que identifican a la persona.
