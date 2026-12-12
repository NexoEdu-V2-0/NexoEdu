# Semáforo de vigencia de datos

| Campo | Valor |
|---|---|
| `metric_key` | `freshness_by_light` |
| Pregunta que responde | ¿Qué tan al día están los datos de contacto de nuestros estudiantes? |
| Lo ve | IA (su colegio) · SA (distrito, por colegio, localidad y barrio) |
| Frecuencia | Diaria (cron de métricas). Cambia solo con el paso de los días, aunque nadie toque nada. |
| Fuente | `tenant.students.data_updated_at` (y los mismos cortes de `students_total`) |
| Población base | `status IN ('ACTIVE', 'ALUMNI')` |
| Historias | Regla en HU-33 (`getFreshnessLight`, S2) · calcula HU-53 · pinta HU-54, HU-55 · mapa HU-56 |

## Fórmula en palabras

Para cada estudiante se cuentan los días entre su última actualización de datos y la fecha de corte, ambas en fecha de Bogotá:

- **Verde:** 90 días o menos.
- **Amarillo:** de 91 a 180 días.
- **Rojo:** más de 180 días, o nunca ha actualizado (`data_updated_at` vacío).

Luego se cuenta cuántos estudiantes hay en cada color. Es exactamente la regla de `getFreshnessLight` en `@nexoedu/shared` (con las constantes `FRESHNESS_GREEN_MAX_DAYS = 90` y `FRESHNESS_YELLOW_MAX_DAYS = 180`); el SQL tiene que dar lo mismo que la función.

## Categorías (`category`)

| Valor | Significa |
|---|---|
| `GREEN` | Datos al día (≤ 90 días). |
| `YELLOW` | Conviene actualizar (91 a 180 días). |
| `RED` | Desactualizado (> 180 días o nunca). |

## Cortes (`dimension_key`)

| `dimension_key` | `dimension_value` | Colegio | Distrito |
|---|---|---|---|
| `all` | `all` | Sí | Sí |
| `grade` | `grade_code` o `alumni` | Sí | Sí |
| `locality` | `locality_id` de residencia o `unknown` | Sí | Sí |
| `neighborhood` | `neighborhood_id` de residencia o `unknown` | Sí | Sí |

## Pseudo-SQL (un colegio)

```sql
WITH base AS (
  SELECT
    CASE
      WHEN data_updated_at IS NULL THEN 'RED'
      -- Restar dos date en Postgres da días enteros. Pasamos el timestamptz
      -- a fecha de Bogotá para que coincida con getFreshnessLight.
      WHEN :metric_date - (data_updated_at AT TIME ZONE 'America/Bogota')::date <= 90  THEN 'GREEN'
      WHEN :metric_date - (data_updated_at AT TIME ZONE 'America/Bogota')::date <= 180 THEN 'YELLOW'
      ELSE 'RED'
    END                                                           AS category,
    CASE WHEN status = 'ALUMNI' THEN 'alumni' ELSE grade_code END AS grade,
    COALESCE(locality_id::text, 'unknown')                        AS locality,
    COALESCE(neighborhood_id::text, 'unknown')                    AS neighborhood
  FROM students
  WHERE status IN ('ACTIVE', 'ALUMNI')
)
SELECT l.category, 'all' AS dimension_key, 'all' AS dimension_value,
       COUNT(b.category) AS value
FROM (VALUES ('GREEN'), ('YELLOW'), ('RED')) AS l(category)
LEFT JOIN base b ON b.category = l.category
GROUP BY l.category
UNION ALL
SELECT category, 'grade',        grade,        COUNT(*) FROM base GROUP BY category, grade
UNION ALL
SELECT category, 'locality',     locality,     COUNT(*) FROM base GROUP BY category, locality
UNION ALL
SELECT category, 'neighborhood', neighborhood, COUNT(*) FROM base GROUP BY category, neighborhood;
```

> Mejor aún: que los límites 90 y 180 lleguen como parámetros desde las constantes de `@nexoedu/shared`, para que nunca se desalineen con la función.

## Cómo se muestra

- **Tablero del colegio (IA):** tarjeta "% datos al día" (= `GREEN ÷ total`). Dona con los tres colores **y** el texto de cada uno ("Al día", "Por vencer", "Desactualizado") con su número, para que no dependa solo del color (accesibilidad). Barras apiladas por grado para ver qué grado está peor.
- **Tablero distrital (SA):** tarjeta "% datos al día en el distrito". Columna "% al día" en la tabla de colegios. Barras apiladas por localidad.
- **Mapa (HU-56):** cada barrio se colorea por `% al día` = `GREEN` del barrio ÷ `students_total` del barrio.
- **Lectura:** con el filtro de periodo, una línea con la evolución de `% al día` por fecha muestra si las campañas están funcionando.

## Ojo con

- Confirmar en una campaña cuenta como actualizar aunque no cambie ningún dato (`sprint-3.md`, T3.4): `data_updated_at` se mueve igual.
- La precarga cuenta como actualización (decisión del [README](README.md#decisiones-tomadas-habith-9-dic)): después de una carga masiva el semáforo sale muy verde durante los primeros 90 días. Al presentar el tablero conviene decirlo.
- Prueba sugerida para HU-53: con los datos demo, el conteo de cada color tiene que coincidir con contar en la lista de estudiantes usando el filtro `freshness` de `GET /students` (T2.8), que usa la misma regla.
