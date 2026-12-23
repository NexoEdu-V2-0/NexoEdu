# HU-09: revisión de los tableros con los datos demo

Subtarea NEXOEDU-116: revisar que los tableros salgan con números que tengan sentido usando `db:seed:demo`. Las pantallas de los tableros (HU-54 y HU-55) son de S4 y aún no existen, así que se revisó lo que van a pintar: las respuestas de `GET /indicators/school` y `GET /indicators/district` (HU-53), bloque por bloque contra los bocetos de [`docs/indicators/tableros.md`](../indicators/tableros.md).

## Cómo se corrió

1. Postgres 16 local, `develop` en `b6935e2`, el 22 de diciembre de 2026.
2. `db:migrate:core`, `db:seed`, `db:migrate:tenants` y `db:seed:demo` (que al final calcula las métricas del día). El seed dejó 2 colegios, 400 estudiantes, 80 egresados, 5 campañas, 344 inscripciones y 331 consentimientos.
3. Con la API levantada: `GET /indicators/school` con `admin.a@demo.nexoedu.test` y `admin.b@demo.nexoedu.test`, y `GET /indicators/district` con el superadmin. Sin filtros (periodo por defecto, 90 días).

## Tablero del colegio (HU-54)

| Bloque del boceto | Colegio Demo A | Colegio Demo B | ¿Se ve bien? |
|---|---|---|---|
| Estudiantes (`students_total`, `students_by_status`) | 195 (155 activos, 40 egresados) y 5 inactivos aparte | 195 (155 activos, 40 egresados) y 5 inactivos aparte | Sí. Grados 1 a 11 con 14 o 15 cada uno. |
| Datos al día (`freshness_by_light`) | 68 al día (35 %), 49 por vencer (25 %), 78 desactualizados (40 %) | 78 (40 %), 47 (24 %), 70 (36 %) | Sí. Salen los tres colores en todos los grados y en egresados. |
| Graduados (`graduates_progress`) | 6 de 19 actualizaron (32 %), 13 inscritos | 7 de 19 (37 %), 13 inscritos | Sí. Hay grupos 11A y 11B, así que la barra por grupo tiene dos filas. |
| Participación en campañas (`campaign_participation`) | Institucional: 24 de 155 (15 %). Distrital: 22 de 200 (11 %) | Institucional: 31 de 155 (20 %). Distrital: 24 de 200 (12 %) | Sí, con dos barras por colegio (una de cada origen). |
| Ocupación de egresados (`alumni_occupation`) | Estudia 13, trabaja 6, ambas 6, ninguna 5, sin respuesta 10 (75 % respondió) | Estudia 4, trabaja 3, ambas 8, ninguna 15, sin respuesta 10 | Sí. Los dos colegios se ven distintos (B con más NINI), lo que sirve para la demo. Años de grado de 2020 a 2026. |

## Tablero distrital (HU-55)

| Bloque del boceto | Valor | ¿Se ve bien? |
|---|---|---|
| Colegios activos | 2 | Sí. |
| Estudiantes | 390 (80 egresados) | Sí, cuadra con la suma de los dos colegios. |
| Datos al día | 146 de 390 (37 %) | Sí. |
| Graduados | 13 de 38 (34 %) | Sí. |
| Por localidad | Las 5 localidades tienen estudiantes; Suroccidente y Metropolitana (las de los colegios) concentran la mayoría | Sí, aunque en la localidad con 10 estudiantes casi todo sale como "menos de 5". |
| Mapa o tabla de calor por barrio | 132 barrios con estudiantes; en 108 el total sale como "menos de 5" y en 130 todo el semáforo | Se ve casi vacío. Ver hallazgo 2. |
| Comparación por colegio | Las dos filas con nombre, localidad, total, semáforo, Graduados y ocupación | Sí. |
| Campaña distrital elegida | "Censo distrital de datos (demo)": 46 de 400 actualizaron (12 %) | Sí, pero ver hallazgo 3. |

## Hallazgos

1. **Las gráficas de líneas tienen un solo punto.** El seed calcula solo el corte de hoy, así que todas las series (`series`) traen una fecha. Las tarjetas y las barras se ven bien; las líneas del periodo de 30, 90 o 365 días no muestran tendencia. Si para la demo se quiere ver la curva, habría que calcular cortes de días pasados; no se hizo porque cambia el alcance de HU-09.
2. **En el distrital, casi todos los barrios salen como "menos de 5".** Es lo esperado con 390 estudiantes repartidos en 132 barrios y la regla de conteos pequeños; no es un error. El mapa (HU-56) o la tabla de calor se verán casi grises con estos datos; los cortes por localidad y por colegio sí tienen números.
3. **La campaña distrital demo cuenta como elegibles a los 10 inactivos.** No tiene filtro de estado (`criteriaStatuses: []`), así que los elegibles son 400 mientras el tablero dice 390 estudiantes. Un inactivo no se puede inscribir, así que la diferencia es pequeña, pero se nota al comparar los dos números. Se arregla poniéndole a la campaña el filtro `ACTIVE` y `ALUMNI` en el seed; eso cambia los valores esperados de [`hu-53-validacion.md`](hu-53-validacion.md), por eso no se tocó aquí.
4. **La campaña institucional cerrada no aparece en los tableros.** "Seguimiento a egresados" cerró hace 100 días y el corte final solo se guarda si la campaña cerró después de un corte anterior, que en una base recién sembrada no existe. Con el periodo de 90 días tampoco saldría, así que no afecta lo que pinta el boceto.

## Conclusión

Con los datos demo, todos los bloques de los dos tableros tienen números con sentido: hay verdes, amarillos y rojos, egresados con ocupación variada, avance de Graduados por grupo y participación en campañas de los dos orígenes. Los puntos 1 y 3 quedan para que Habith decida si se ajustan.
