# Participación en campañas

| Campo | Valor |
|---|---|
| `metric_key` | `campaign_participation` |
| Pregunta que responde | De los estudiantes que debían participar en cada campaña, ¿cuántos se inscribieron y cuántos ya actualizaron? |
| Lo ve | IA (campañas de su colegio y distritales que lo alcanzan) · SA (solo campañas distritales, en total y por colegio) |
| Frecuencia | Diaria, mientras la campaña está activa, más un corte final en el primer cálculo exitoso del colegio después de cerrar (ver "Corte final") |
| Fuente | `tenant.campaigns`, `public.district_campaigns` (criterios de `contratos.md §3.4`), `tenant.campaign_enrollments`, `tenant.students` |
| Población base | Estudiantes **elegibles** según los criterios de la campaña en la fecha de corte |
| Historias | Elegibilidad en HU-42 (`EligibilityService`) · seguimiento HU-47 · calcula HU-53 · pinta HU-54, HU-55 |

## Fórmula en palabras

Los estudiantes `INACTIVE` (retirados o trasladados) no cuentan en ninguna de las tres cifras, aunque se hubieran inscrito antes. Decidido por Habith el 22 de diciembre de 2026.

Para cada campaña activa que le toca al colegio (sus campañas institucionales y las distritales cuyo alcance lo incluye):

1. **Elegibles:** estudiantes que cumplen los criterios de la campaña ese día (la misma regla que `isEligible` / `countEligible`). Los `INACTIVE` nunca son elegibles.
2. **Inscritos:** estudiantes con una inscripción en la campaña, en cualquier estado (`ENROLLED` o `UPDATED`).
3. **Actualizaron:** inscripciones en estado `UPDATED`.

La campaña Graduados **no** entra aquí: tiene su propia ficha, [`graduates_progress`](graduates_progress.md), porque es permanente y se mide distinto.

## Categorías (`category`)

| Valor | Significa |
|---|---|
| `eligible` | Debían participar. |
| `enrolled` | Se inscribieron (incluye los que ya actualizaron). |
| `updated` | Actualizaron o confirmaron sus datos. |

"Faltan" no se guarda: se calcula al leer como `eligible − updated`.

## Cortes (`dimension_key`)

| `dimension_key` | `dimension_value` | Colegio | Distrito |
|---|---|---|---|
| `campaign` | uuid de la campaña (institucional o distrital) | Sí | Sí, solo distritales |

Aquí no hay fila `all`: sumar campañas distintas no tiene sentido. Cada fila es de una campaña.

Para que el superadmin compare colegios dentro de una campaña distrital, el endpoint lee las filas de esa campaña en `school_metrics_daily` de todos los colegios (regla 9 del README).

## Pseudo-SQL (un colegio)

```sql
-- 1) Campañas a medir hoy: institucionales del colegio + distritales que lo alcanzan
--    (activas el día del cálculo, o que cerraron desde el último corte anterior
--    de este colegio, para guardar el corte final; ver "Corte final" más abajo).
--    El alcance de las distritales (scope ALL / LOCALITIES / TENANTS) lo resuelve
--    el servicio antes de llamar a esta consulta, que recibe la lista ya filtrada.

-- 2) Por cada campaña (campaign_origin, campaign_id, criterios):
SELECT 'eligible' AS category, 'campaign' AS dimension_key, :campaign_id AS dimension_value,
       COUNT(*) AS value
FROM students s
WHERE s.status <> 'INACTIVE'
  /* criterios de §3.4, cada uno solo si no está vacío */
  AND (:grades       IS NULL OR s.grade_code      = ANY(:grades))
  AND (:statuses     IS NULL OR s.status          = ANY(:statuses))
  AND (:locality_ids IS NULL OR s.locality_id     = ANY(:locality_ids))
  AND (:neigh_ids    IS NULL OR s.neighborhood_id = ANY(:neigh_ids))
  AND (:min_age      IS NULL OR age_on(s.birth_date, :metric_date) >= :min_age)
  AND (:max_age      IS NULL OR age_on(s.birth_date, :metric_date) <= :max_age)
  AND (:ready        IS NULL OR s.ready_to_graduate = :ready)
UNION ALL
SELECT 'enrolled', 'campaign', :campaign_id, COUNT(*)
FROM campaign_enrollments e
JOIN students s ON s.id = e.student_id AND s.status <> 'INACTIVE'
WHERE e.campaign_origin = :origin AND e.campaign_id = :campaign_id
UNION ALL
SELECT 'updated', 'campaign', :campaign_id, COUNT(*)
FROM campaign_enrollments e
JOIN students s ON s.id = e.student_id AND s.status <> 'INACTIVE'
WHERE e.campaign_origin = :origin AND e.campaign_id = :campaign_id
  AND e.status = 'UPDATED';
-- age_on = edad cumplida a la fecha de Bogotá; en el código real es el mismo
-- fragmento SQL que usa EligibilityService, no una función nueva en la base.
```

Distrito: para cada campaña **distrital**, suma de las tres categorías de todos los colegios. Las institucionales no suben al distrito (son del colegio).

## Cómo se muestra

- **Tablero del colegio (IA):** barras horizontales, una por campaña activa, con la parte "actualizaron" llena sobre el total de elegibles y el texto "120 de 300 (40 %)". Chip "Distrital" o "Institucional". Tarjeta "Campañas activas" con el número de campañas.
- **Tablero distrital (SA):** filtro de campaña distrital. Con una campaña elegida: tarjeta con el % del distrito y tabla de colegios ordenable por % de participación (filas de cada colegio en `school_metrics_daily`).
- **Detalle de campaña (HU-47):** esa pantalla calcula en vivo para la campaña abierta; el tablero usa esta ficha. Deben dar lo mismo el día del corte.
- **Lectura:** "% participación" = `updated ÷ eligible`; "% inscripción" = `enrolled ÷ eligible`; "faltan" = `eligible − updated`.

## Ojo con

- Un estudiante puede inscribirse y luego dejar de ser elegible (por ejemplo, se gradúa). Sigue contando como inscrito, así que `updated` puede superar a `eligible` en casos raros. El tablero limita el porcentaje a 100 % y el CSV muestra los números reales.
- Las campañas cerradas dejan de calcularse después del corte final; el tablero muestra el último valor guardado de cada una.
- Los criterios no cambian una vez empieza la campaña (409 `CAMPAIGN_ALREADY_STARTED`), así que los elegibles solo se mueven porque los estudiantes cambian (grado, estado, edad).

## Corte final

Una campaña entra en el cálculo de un colegio para el día `D` si está activa ese día **o si cerró desde el último corte anterior a `D`** de ese colegio, es decir, si su fecha de cierre en Bogotá es **igual o posterior** a:

```sql
SELECT max(metric_date) FROM school_metrics_daily
WHERE tenant_id = :tenant_id AND metric_date < :metric_date;
```

Va "igual" porque una campaña que cierra durante el día de ese corte se calculó todavía abierta, y su corte final aún no está guardado. Si el colegio no tiene cortes anteriores, se toman las que cerraron desde el día antes de `D`.

No se usa la marca de agua (`school_metrics_watermarks`) porque al recalcular el mismo día la marca ya vale `D`, y la campaña quedaría por fuera justo cuando se borran las filas de ese día.

Antes la regla era "cerraron ayer", pero si el cálculo de ese día fallaba, la campaña se quedaba sin corte final para siempre. Con el último corte, el corte final se guarda en el siguiente cálculo exitoso.

**Ejemplo 1: un día falla.** Una campaña cierra el 20. El cálculo del colegio B falla el 21, así que su último corte sigue siendo el 20. El 22, el último corte anterior es el 20, la campaña todavía entra y su corte final queda con fecha 22. El 21 no se rellena (regla 6 del [README](README.md)).

**Ejemplo 2: recalcular el mismo día.** Una campaña cierra el 20 y el cálculo del 21 sale bien: el último corte anterior al 21 es el 20, la campaña entra y queda su corte final del 21. Esa tarde alguien corre `POST /indicators/recalculate` para el 21: se borran las filas del 21, el último corte anterior al 21 sigue siendo el 20 y la campaña vuelve a entrar, así que su corte final se guarda otra vez. Con la marca de agua (que ya valía 21) la campaña habría quedado por fuera y el borrado se habría llevado su corte final.

Decidido por Habith el 22 de diciembre de 2026, al arrancar HU-53.
