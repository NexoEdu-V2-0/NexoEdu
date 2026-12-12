# 0014 — Integridad de datos: staging, upsert y marcas de agua

- **Estado:** Aceptada
- **Fecha:** 2026-12-11
- **Decide:** Habith (Scrum Master), con Jorge
- **¿Se aparta del PDF de arquitectura?:** No
- **Complementa:** ADR 0004 (carga masiva todo o nada) y ADR 0006 (migraciones por schema). La ADR 0008 (transacción de la carga masiva, HU-38) debe seguir lo que se decide aquí.

## Contexto
Al revisar el #59 (runner de migraciones tenant) discutimos qué pasa cuando algo falla a mitad de camino: una migración de un colegio, una carga masiva o el cálculo de métricas. La prioridad del equipo es la integridad de los datos: un proceso termina completo o deja todo como estaba. Hay tres lugares donde esto aplica y cada uno necesita una herramienta distinta:

1. **Migraciones** (cambian la estructura de cada schema).
2. **Carga masiva** de estudiantes (S2, HU-38).
3. **Métricas** precalculadas (S3, HU-53).

## Opciones
1. **Dejar cada proceso como lo resuelva quien lo programe:** rápido, pero cada uno queda con reglas distintas y es difícil de explicar en la sustentación.
2. **Una regla común: primero staging, luego la base solo si todo salió bien, con upsert donde se vuelve a escribir sobre datos existentes:** un poco más de trabajo, pero el comportamiento es el mismo en todo el sistema y se puede probar.

## Decisión
Opción 2.

### 1. Migraciones
- Toda migración pasa primero por el entorno de pruebas (Supabase + Render), que es nuestro **staging**. A la Alcaldía solo llega una migración que ya se aplicó bien en pruebas.
- **Todo o nada por colegio:** cada colegio recibe la migración completa o se queda como estaba. Para eso cada migración tenant tiene que correr dentro de una transacción. Jorge comprueba en S1 si `prisma migrate deploy` ya la envuelve (prueba: una migración de dos sentencias donde la segunda falla; si la primera quedó aplicada, no la envuelve). Si no la envuelve, desde ahí cada SQL de migración tenant lleva `BEGIN;` al inicio y `COMMIT;` al final, y se revisa en el PR igual que la regla de no poner el nombre del schema. El resultado se anota en `contratos.md §4.2`.
- Si un colegio falla, el runner sigue con los demás para reportarlos todos, pero **el despliegue se detiene**: no se publica la API nueva y todos siguen con la versión anterior.
- Las migraciones siguen expand-contract (`AGENTS.md §10`), para que la API anterior funcione aunque algunos colegios ya tengan la estructura nueva.
- Upsert y marcas de agua no aplican a migraciones: no mueven datos.

### 2. Carga masiva de estudiantes
- **Staging:** el archivo se carga primero en una tabla temporal, se valida completo (formato, catálogos, documento único dentro del archivo y contra `public`) y solo si todo pasa se copia a `students` en una sola transacción. Si una fila falla no se guarda nada (ADR 0004).
- **Upsert por documento:** si el documento no existe en el colegio, se inserta; si ya existe en ese mismo colegio, se actualiza. Si existe en otro colegio, es un error de la fila (los traslados son otro flujo, ver `DEBT.md`).
- Los estudiantes que están en la base y no vienen en el archivo **no se borran**.
- **Riesgo aceptado:** volver a subir un Excel viejo sobrescribe datos que los estudiantes ya actualizaron en campañas. Para controlarlo:
  - La pantalla de carga muestra una advertencia fija antes de confirmar.
  - Cada campo que cambia la carga queda en `data_change_history` con `source = IMPORT` y el valor anterior, así que los datos se pueden recuperar desde la base.
  - Si no se recuperan, el colegio lanza una campaña para que los estudiantes vuelvan a actualizar.

### 3. Métricas (S3)
- **Upsert:** `school_metrics_daily` y `district_metrics_daily` se escriben con `INSERT … ON CONFLICT DO UPDATE` sobre su llave única; correr el proceso dos veces el mismo día da el mismo resultado (ya está así en `docs/indicators/README.md`).
- **Staging:** cada colegio se calcula aparte y sus filas se publican en una sola transacción, para que los tableros nunca muestren un colegio a medio calcular.
- **Marca de agua:** cada colegio guarda la fecha de su último cálculo exitoso. Sirve para saber qué colegios quedaron atrasados (por ejemplo, porque Render estaba dormido o porque uno falló) y volver a correr solo esos. Ojo: no se usa para leer solo los estudiantes que cambiaron, porque el semáforo depende de la fecha de hoy y hay que contar a todos cada día.

## Consecuencias
- La ADR 0008 (HU-38, Daniel) diseña la transacción de la carga sobre esta base: tabla staging, validación completa y upsert.
- Hace falta una tabla o columna para la marca de agua de métricas; se define en HU-53 y se agrega a `contratos.md §3`.
- La advertencia de la carga masiva es un texto fijo en la pantalla de HU-38 (front).
- Recuperar datos después de una carga equivocada es, por ahora, un proceso manual con `data_change_history`. Si pasa seguido, se evalúa una pantalla de restauración.
- **Antes de la primera migración tenant de S2 (tarea T2.0 de `sprint-2.md`, bloqueante):** Jorge confirma lo de la transacción y deja la regla final en `contratos.md §4.2`. Mientras tanto, la única migración tenant es `tenant_init`, que se aplica sobre un schema vacío: si falla, el colegio queda en `ERROR` y se reintenta sin perder datos.
