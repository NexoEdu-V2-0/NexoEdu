# Carga masiva de estudiantes: plantilla oficial

Este documento explica la plantilla que descarga el administrador del colegio para cargar estudiantes en bloque (HU-36). La plantilla se descarga desde `GET /imports/template?format=xlsx|csv` (por defecto `xlsx`) y solo la puede pedir el administrador de un colegio.

La lista de columnas vive en un solo lugar: `IMPORT_COLUMNS` en `packages/shared/src/imports.ts`. La plantilla y el lector de la carga (HU-37) salen de esa lista, así que si cambia una columna cambian los dos.

## Cómo se llena

1. Descarga la plantilla (Excel recomendado: trae listas desplegables).
2. Llena la hoja **Estudiantes** desde la fila 2, un estudiante por fila. No cambies los encabezados ni su orden.
3. Sube el archivo. El sistema lo valida completo antes de guardar nada.

## Columnas

| Encabezado | Obligatorio | Formato o valores | Ejemplo | Descripción |
|---|---|---|---|---|
| `tipo_documento` | Sí | Código del catálogo (TI, CC, RC…) | `TI` | Tipo de documento del estudiante. |
| `numero_documento` | Sí | Solo dígitos y letras, sin puntos ni espacios | `1043123456` | Único en todo el sistema. |
| `nombres` | Sí | Texto | `Ana María` | Nombres del estudiante. |
| `apellidos` | Sí | Texto | `Pérez Gómez` | Apellidos del estudiante. |
| `fecha_nacimiento` | Sí | `AAAA-MM-DD` | `2010-05-03` | Fecha de nacimiento. |
| `genero` | Sí | Código del catálogo (F, M…) | `F` | Género del estudiante. |
| `correo` | Sí | Correo válido | `ana.perez@example.com` | Con este correo se activa la cuenta; es único. |
| `telefono` | No | Texto | `3001234567` | Teléfono de contacto. |
| `direccion` | No | Texto | `Calle 45 # 12-34` | Dirección de residencia. |
| `localidad` | Sí | **Nombre** de la localidad | `Suroccidente` | Localidad de residencia. |
| `barrio` | Sí | **Nombre** del barrio | `Alfonso López` | Debe pertenecer a la localidad indicada. |
| `grado` | Sí | Código del grado (9, 10, 11…) | `11` | Grado actual. |
| `grupo` | No | Texto | `11A` | Grupo o curso. |
| `por_graduarse` | No | `SI` o `NO` | `NO` | Solo para grado 11. Vacío se toma como `NO`. |

## Códigos y nombres

- `tipo_documento`, `genero` y `grado` se escriben con su **código** del catálogo (`TI`, `M`, `11`).
- `localidad` y `barrio` se escriben con su **nombre**, porque el administrador no conoce los ids. Los nombres de los 187 barrios son únicos.
- `por_graduarse` se escribe `SI` o `NO`.

En la plantilla de Excel estos campos son listas desplegables que salen de una hoja oculta llamada `Listas`; no la borres. Las columnas `numero_documento`, `fecha_nacimiento`, `telefono`, `grado` y `grupo` tienen formato de texto para que Excel no convierta las fechas en números ni quite los ceros a la izquierda.

## Formato CSV

- Separado por comas, codificación UTF-8 (con BOM, para que Excel respete las tildes).
- La plantilla trae solo la línea de encabezados, sin fila de ejemplo: si se olvidara borrarla, se importaría como un estudiante real.

## Todo o nada

La carga es de todo o nada (ADR 0004): si una sola fila tiene errores no se guarda ninguna y el sistema devuelve los errores por fila. Un documento que ya existe en el mismo colegio actualiza al estudiante (ADR 0014). La validación y los códigos de error de cada fila los implementa HU-37.

## Al confirmar

Se guarda en el lote `unchanged_count`: las filas de estudiantes que ya existían y no cambiaron nada. Los cambios reales son `updateCount - unchangedCount`. `updateCount` sigue contando todas las filas con un documento que ya existe, porque el diálogo previo avisa cuántos se podrían sobrescribir (ADR 0014) (HU-39, PR pendiente).

## Límites

La plantilla de Excel trae listas desplegables y formato hasta la fila 5001 (5000 estudiantes, el máximo por carga).
