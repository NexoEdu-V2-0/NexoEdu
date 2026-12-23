# HU-53: validación contra la hoja a mano

Se comparó lo que guarda el cálculo de HU-53 con [`hu-53-indicadores-a-mano.xlsx`](hu-53-indicadores-a-mano.xlsx), siguiendo los pasos de su hoja "Léeme".

## Cómo se corrió

1. Base local con `db:migrate:core`, `db:seed`, `db:migrate:tenants` y `db:seed:demo` (que al final calcula las métricas), el 22 de diciembre de 2026, el mismo día que fija la hoja.
2. Se sacaron las filas del 2026-12-22 de los colegios demo con la consulta de la hoja ("Consulta") y las del distrito con:

   ```sql
   select metric_key, category, dimension_key, dimension_value, value
   from district_metrics_daily where metric_date = '2026-12-22';
   ```

3. Se compararon con las hojas "Colegio" (columna `valor_a_mano`) y "Distrito" (columna `valor_real (tabla)`), por llave completa (`colegio`, `metric_key`, `category`, `dimension_key`, `dimension_value`).

## Resultado

| Tabla | Filas en la hoja | Filas de HU-53 | Diferencias | Faltan | Sobran |
|---|---|---|---|---|---|
| `school_metrics_daily` (2 colegios) | 990 | 990 | 0 | 0 | 0 |
| `district_metrics_daily` | 782 | 782 | 0 | 0 | 0 |

Todos los valores coinciden. La hoja "Distrito" además muestra qué celdas salen como "menos de 5"; en la API eso es `"LT5"` y lo cubren las pruebas e2e de `GET /indicators/district`.

## Cambio de regla: los inactivos no son elegibles

Ese mismo día Habith decidió que un estudiante `INACTIVE` nunca es elegible para una campaña. En los datos demo solo cambia el censo distrital, que no filtra por estado: sus elegibles pasan de 200 a 195 por colegio y de 400 a 390 en el distrito. La hoja quedó actualizada y se volvió a comparar contra un cálculo nuevo, con las mismas filas y cero diferencias.
