# Datos de catálogos (seed)

Fuente: CSV de la v1 (`Database_Structure/CSV para insercion de datos/`): localidades, barrios, tipos de documento, géneros y grados. No se usó ningún archivo con datos de personas.
Fecha de extracción: 9 de diciembre de 2026.

Limpieza aplicada:
- Nombres con mayúscula inicial y tildes correctas (por ejemplo, "Boyaca" pasa a "Boyacá" y "Santo Domigo" a "Santo Domingo").
- Sin espacios dobles ni filas vacías. Se verificó que no hubiera barrios duplicados.
- Las localidades usan su nombre oficial (Norte-Centro Histórico, Metropolitana, Suroccidente, Suroriente y Riomar), y sus ids son los mismos que usaba la v1 en `locality_id`.
- Cada barrio tiene un `code` estable (el nombre sin tildes, en minúscula y con guiones). Sirve para cruzarlo con el GeoJSON del mapa.
- Los grados van del 1 (Primero) al 11 (Undécimo).

Ajustes para que coincidan con `docs/plans/contratos.md §3.2` (10 de diciembre de 2026):
- `grades.json`: el `code` es texto (`"1"` … `"11"`) y el orden va aparte en `sort_order`. Así se puede agregar el grado `"0"` (Transición) más adelante sin cambiar el tipo. Por ahora no se incluye.
- `document-types.json`: se quitó LC (licencia de conducción, no aplica a estudiantes) y se agregó NUIP, para quedar con los 7 del contrato: CC, TI, CE, PA, RC, PPT y NUIP.
- `localities.json`: cada localidad tiene un `code` con la misma regla de los barrios.
- `neighborhoods.json`: cada barrio tiene un `id` fijo (1 a 187). **No cambies los ids existentes**: los colegios y estudiantes guardan ese número. Un barrio nuevo va al final con el siguiente id libre.

Se cargan con `pnpm --filter api db:seed` (ver `../seed.ts`).

Conteos: 5 localidades, 187 barrios, 7 tipos de documento, 3 géneros y 11 grados.
