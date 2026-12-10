# Datos de catálogos (seed)

Fuente: CSV de la v1 (`Database_Structure/CSV para insercion de datos/`): localidades, barrios, tipos de documento, géneros y grados. No se usó ningún archivo con datos de personas.
Fecha de extracción: 9 de diciembre de 2026.

Limpieza aplicada:
- Nombres con mayúscula inicial y tildes correctas (por ejemplo, "Boyaca" pasa a "Boyacá" y "Santo Domigo" a "Santo Domingo").
- Sin espacios dobles ni filas vacías. Se verificó que no hubiera barrios duplicados.
- Las localidades usan su nombre oficial (Norte-Centro Histórico, Metropolitana, Suroccidente, Suroriente y Riomar), y sus ids son los mismos que usaba la v1 en `locality_id`.
- Cada barrio tiene un `code` estable (el nombre sin tildes, en minúscula y con guiones). Sirve para cruzarlo con el GeoJSON del mapa.
- Los grados van del 1 (Primero) al 11 (Undécimo).

Conteos: 5 localidades, 187 barrios, 7 tipos de documento, 3 géneros y 11 grados.
