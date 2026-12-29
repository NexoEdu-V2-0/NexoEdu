# Bocetos de los tableros

Bocetos de baja fidelidad para acordar **qué va y dónde** antes de S4. Los colores, la tipografía y los componentes salen del sistema de diseño (HU-58); las gráficas son de Recharts (`contratos.md`, S4). Si alguien prefiere pasarlos a Excalidraw, se guardan como `tablero-admin.excalidraw.png` y `tablero-distrital.excalidraw.png` en esta misma carpeta y se enlazan aquí.

> El 28 dic se rediseñó la distribución de los dos tableros (artifact «NexoEdu web: vistas actuales», tableros «Inicio»). Estos bocetos siguen valiendo para saber qué ficha alimenta cada bloque, no para la posición: el periodo va encima de las cifras (en el distrito, junto a la localidad) y la campaña en la comparación por colegio.

Cada bloque dice de qué ficha sale entre corchetes, por ejemplo `[freshness_by_light]`.

## Reglas para los dos tableros

- Solo leen `school_metrics_daily` / `district_metrics_daily` a través de `GET /indicators/school` y `GET /indicators/district` (HU-53). Nada de consultas en vivo.
- Arriba a la derecha: "Datos con corte al <fecha>" (la `metric_date` más reciente). Si el corte tiene más de 1 día, el texto va en amarillo: así nadie confunde un número viejo con uno de hoy (en pruebas pasa porque Render se duerme).
- Filtro de periodo: 30, 90 o 365 días. Las tarjetas muestran el último corte del periodo; las líneas muestran la serie.
- Cada gráfica tiene estado de carga (`Skeleton`), vacío (`EmptyState`) y error (`toastApiError`).
- Los colores del semáforo siempre llevan el texto al lado ("Al día", "Por vencer", "Desactualizado"), no solo el color.
- En 360 px las tarjetas pasan a una columna y las gráficas se apilan; la comparación por colegio pasa a ser una lista con «Ordenar por».
- Botón "Exportar CSV" (HU-57) con los mismos filtros.
- Solo en el tablero distrital y el mapa: los conteos de 1 a 4 se ven como "menos de 5" ([regla de conteos pequeños](README.md#regla-de-conteos-pequeños)).

---

## Tablero del colegio (IA) · `/admin/dashboard` · HU-54 (José)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ I.E.D. Colegio Ejemplo                    Periodo [90 días ▾]  [Exportar CSV]│
│                                                 Datos con corte al 28 dic   │
├───────────────────┬───────────────────┬───────────────────┬──────────────────┤
│ Estudiantes       │ Datos al día      │ Graduados         │ Campañas activas │
│ 1.240             │ 68 %              │ 71 %              │ 3                │
│ de ellos 310      │ 843 de 1.240      │ 85 de 120         │ 1 distrital      │
│ egresados         │                   │ faltan 35         │ 2 institucionales│
│ [students_total]  │ [freshness_by_    │ [graduates_       │ [campaign_       │
│ [students_by_     │  light]           │  progress]        │  participation]  │
│  status]          │                   │                   │                  │
├───────────────────┴─────────────┬─────┴───────────────────┴──────────────────┤
│ Semáforo de vigencia            │ Participación en campañas                  │
│        ╭────╮                   │ Actualiza tus datos 2027  [Distrital]      │
│      ╭─┤    ├─╮   ● Al día  843 │ ████████████░░░░░░░░  120 de 300 (40 %)    │
│      │ ╰────╯ │   ● Por vencer  │ Jornada de egresados   [Institucional]     │
│      ╰────────╯      210        │ ██████████████████░░  180 de 200 (90 %)    │
│                   ● Desactua-   │ Ruta de becas          [Institucional]     │
│                     lizado 187  │ ████░░░░░░░░░░░░░░░░   12 de  60 (20 %)    │
│ [freshness_by_light · all]      │ [campaign_participation · campaign]        │
├─────────────────────────────────┼────────────────────────────────────────────┤
│ Vigencia por grado              │ Campaña Graduados por grupo                │
│ 11  ██████████▓▓▓░░             │ 11A ████████████████░░░  34 de 40          │
│ 10  ████████▓▓▓▓░░░             │ 11B ██████████████░░░░░  30 de 40          │
│  9  ███████▓▓▓░░░░░             │ 11C ██████████░░░░░░░░░  21 de 40          │
│ …                               │              [Ver quiénes faltan →]        │
│ Egr ███▓▓▓░░░░░░░░░             │                                            │
│ [freshness_by_light · grade]    │ [graduates_progress · group]               │
├─────────────────────────────────┴────────────────────────────────────────────┤
│ Ocupación de egresados                    310 egresados · 62 % respondió     │
│ Estudia            ███████████████  38 %                                     │
│ Trabaja            ██████████       27 %                                     │
│ Estudia y trabaja  ██████           16 %                                     │
│ Ni estudia ni trab ███████          19 %                                     │
│ Sin respuesta      ░░░░░░░░░░░░░░░  118 (gris, aparte del 100 %)            │
│ [alumni_occupation · all]                        Año de grado [Todos ▾]      │
└──────────────────────────────────────────────────────────────────────────────┘
```

Notas para José:

- Las cuatro tarjetas de arriba son las de T4.1 (`sprint-4.md`).
- "Ver quiénes faltan" navega al seguimiento de Graduados (HU-46), que es una lista en vivo; el tablero no muestra nombres.
- En 360 px el orden de apilado es: tarjetas → semáforo → Graduados → campañas → vigencia por grado → ocupación.

---

## Tablero distrital (SA) · `/superadmin/dashboard` · HU-55 (Oscar)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Distrito de Barranquilla        Periodo [90 días ▾]  Campaña [Todas ▾]       │
│ Localidad [Todas ▾]                            [Exportar CSV]                │
│                                                 Datos con corte al 28 dic    │
├───────────────────┬───────────────────┬───────────────────┬──────────────────┤
│ Colegios activos  │ Estudiantes       │ Datos al día      │ Graduados        │
│ 152               │ 184.300           │ 61 %              │ 58 %             │
│                   │ 41.200 egresados  │                   │ cumplieron       │
│ [colegios en el   │ [students_total]  │ [freshness_by_    │ [graduates_      │
│  último corte]    │                   │  light]           │  progress]       │
├───────────────────┴───────────────────┴─────────┬─────────┴──────────────────┤
│ Mapa por barrio (HU-56, Could)                  │ Por localidad              │
│ ┌─────────────────────────────────────────────┐ │ Indicador [% al día ▾]     │
│ │                                             │ │ Riomar        ████████ 72 %│
│ │   (polígonos de barrios coloreados por      │ │ Norte-Centro  ███████  66 %│
│ │    el indicador elegido; tooltip con        │ │ Suroccidente  █████    51 %│
│ │    nombre, valor y número de estudiantes)   │ │ Suroriente    █████    49 %│
│ │                                             │ │ Metropolitana ████     45 %│
│ │ Leyenda ░▒▓█     © OpenStreetMap contributors│ │                            │
│ └─────────────────────────────────────────────┘ │ [* · locality]             │
│ Si no hay GeoJSON: tabla de calor por barrio.   │                            │
│ [freshness_by_light / students_total ·          │                            │
│  neighborhood]                                  │                            │
├─────────────────────────────────────────────────┴────────────────────────────┤
│ Comparación por colegio                                       Buscar [     ] │
│ Colegio            Localidad     Estudiantes  % al día  Graduados %  % NINI  │
│ I.E.D. Colegio A   Riomar             1.240      68 %        71 %     19 %   │
│ I.E.D. Colegio B   Suroriente           980      44 %        52 %     27 %   │
│ …                                           (ordenable por cualquier columna)│
│ [school_metrics_daily · all de cada colegio, unido a public.tenants]         │
├──────────────────────────────────────────────────────────────────────────────┤
│ Con una campaña distrital elegida en el filtro:                              │
│ "Actualiza tus datos 2027"   52 % del distrito actualizó (95.800 de 184.300) │
│ Tabla de colegios ordenable por % de participación                           │
│ [campaign_participation · campaign]                                          │
├──────────────────────────────────────────────────────────────────────────────┤
│ Ocupación de egresados por localidad (barras apiladas)                       │
│ Riomar        ▓▓▓▓▓▓▓▒▒▒▒▒░░░  estudia · trabaja · ambas · ninguna           │
│ …                                                                            │
│ [alumni_occupation · locality]                                               │
└──────────────────────────────────────────────────────────────────────────────┘
```

Notas para Oscar:

- El filtro de localidad cambia todo el tablero a los números de esa localidad (filas `dimension_key = 'locality'` de `district_metrics_daily`) y filtra la tabla de colegios por la localidad **del colegio**.
- "% NINI" = `NEITHER ÷ (total − UNKNOWN)` de `alumni_occupation` (ver su ficha).
- El mapa es Could (HU-56): si no llega, el espacio se queda con la tabla de calor por barrio. El resto del tablero no depende de él.
- El superadmin no ve nombres de estudiantes en este tablero; para eso está el acceso contextual (S4).
