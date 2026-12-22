# Mejoras pendientes de la carga masiva

Lista de trabajo que salió de medir la confirmación de 5.000 filas en Supabase (HU-38, 16 dic). No es documentación definitiva: cada punto le pertenece a una HU y a un dueño, que lo lleva a su lugar cuando lo haga.

> **Cómo se mantiene este archivo**
>
> - Quien termine un punto lo **borra de aquí** en el mismo PR y deja la decisión, con el número del PR y la HU, donde corresponde: `contratos.md` (endpoints, tipos, tablas), `docs/imports.md` (reglas de la carga y la plantilla), `docs/mail.md` (correo e invitaciones), un ADR si es una decisión de arquitectura, o `docs/context/DEBT.md` si se decide no hacerlo.
> - Si un punto se descarta, también se borra, dejando el motivo en `DEBT.md` o en el PR.
> - Cuando no quede ningún punto, **se borra este archivo** y su línea en `docs/plans/README.md`.
> - Trazabilidad: lo que se hizo queda en el PR que borró cada punto y en la documentación de destino (con su número de PR). Esta versión completa se puede ver siempre en el historial de git del archivo.

## Medición (Supabase pruebas, API local de Jorge, MAIL_PROVIDER=console)
- Validar 5.000 filas (`POST /imports`): 4,29 s.
- Confirmar, parte de datos (transacción con 5.000 CREATE): ~10 s (entre 7 y 13 s, porque Network redondea).
- Invitaciones: 3.628 en 45 min (00:32 → 01:17 UTC), ≈ 0,74 s cada una, una por una dentro de la misma petición; las 5.000 tardarían ~62 min. A las 01:17 la API se reinició (nest --watch detectó un cambio) y cortó las que faltaban; los datos no se afectaron. Ojo: medido desde Colombia contra Supabase en Virginia; en Render (misma región) cada consulta tarda milisegundos.
- Segunda corrida (mismo archivo, 5.000 UPDATE sin cambios reales): confirmar 2,29 s, sin invitaciones (solo las filas nuevas reciben). Como las filas sin cambios no se tocan, casi todo el tiempo es leer y comparar; la UI muestra "0 nuevos y 5.000 actualizados" porque cuenta las filas UPDATE, aunque no cambien.
- Base local (Postgres 16): validar 1,5 s, confirmar con invitaciones 39 s.

## 1. Front (José, HU-40)

### Diálogo de confirmación
- Hoy, después de "Confirmar importación", el diálogo queda abierto con el botón deshabilitado mientras corre la petición. Sí se puede cerrar, pero no se nota.
- Propuesta: el diálogo se cierra apenas el admin confirma y lo lleva a la pantalla de progreso del lote, sin temporizador. Además, una X visible y cerrar con Esc, como los demás `Dialog`.
- Si se prefiere el cierre automático, 5 s basta; pero cerrar al confirmar es más simple y no deja al usuario esperando un tiempo arbitrario.

### Pantalla de progreso en dos etapas
1. **Guardando estudiantes** (la importante): mientras el lote esté `IMPORTING`, con el aviso "No cierres la página". Barra con avance real cuando HU-39 agregue `progress` (0-100); antes, solo indicador de carga.
2. **Enviando invitaciones** (en segundo plano): empieza cuando el lote queda `IMPORTED`. El admin puede salir y seguir usando la página. Muestra "X de N enviadas" y "N con error".
- La notificación in-app `IMPORT_FINISHED` llega apenas se guardan los estudiantes; las invitaciones enviadas y con error se ven en el detalle del lote.
- En el detalle del lote, "N invitaciones sin enviar" con el botón de reintentar (`POST /imports/:id/invitations/retry`).

### Resultado de la importación
- Mostrar los cambios reales: "X nuevos, Y actualizados y Z sin cambios", con Y = `updateCount - unchangedCount` (el back devuelve `unchangedCount` desde HU-39; en lotes confirmados antes viene null y ahí no se puede calcular). Hoy dice "0 nuevos y 5.000 actualizados" aunque ninguno haya cambiado.

### Pantalla de descarga de la plantilla
- Hacer más grande y visible la recomendación de usar el Excel (no el CSV).
- Decir que el Excel trae una hoja "Instrucciones" que explica cómo llenar cada columna.

## 2. Back (Jorge, HU-39, S3)
- El front consulta `GET /imports/:id` cada pocos segundos mientras el lote esté `IMPORTING` o con invitaciones en curso.

### Lista de estudiantes
- Filtro "pendientes de activar" en la lista de estudiantes.

### Límite diario de Brevo (decisión de Habith)
- `MAIL_DAILY_LIMIT=300` (plan gratis de Brevo): 5.000 invitaciones tardan **17 días** en salir.
- Opciones: subir de plan en el proveedor, invitar por tandas, o que el colegio active a los estudiantes de otra forma.
- En la Alcaldía lo normal es su propio correo institucional (Microsoft 365 o Google Workspace del dominio .gov.co, o su servidor de correo) por el adaptador `smtp`. El límite lo pone ese servidor, no Brevo, así que `MAIL_DAILY_LIMIT` y el envío pausado (correos por minuto) deben quedar configurables.

### Optimizar cada invitación (HU-39)
- Cada invitación vuelve a consultar cuenta y membresía justo antes de enviar y emite su token uno por uno. Se podrían agrupar los tokens (`createMany`).
- Todo lo de esta sección sirve con cualquier proveedor (console, smtp o brevo): nada depende de una API exclusiva de Brevo (ADR 0002, portabilidad).

## 3. Plantilla (Habith, HU-36)
- Ya se normaliza: tipo de documento, género y documento en mayúsculas (al documento también se le quitan puntos, espacios y guiones); correo en minúsculas; localidad, barrio, grado y por_graduarse sin importar mayúsculas, tildes ni espacios de más.
- Falta normalizar el **grupo**: hoy es texto libre y "11A", "11 a" y "11-A" quedan como tres grupos distintos. Propuesta: mayúsculas, sin espacios ni guiones ("11 a" → "11A", "9-2" → "92"), máximo 10 caracteres; y explicarlo en la hoja "Instrucciones" con ejemplos.
- Nombres y apellidos: quitar los dobles espacios internos.
- Al cambiar la normalización del grupo, revisar que el alta individual (HU-27) y la edición (HU-29/HU-41) usen la misma regla, para que no haya dos formatos.

## Resumen: optimizaciones del envío de invitaciones (prioridad)
El servicio de correo (HU-49) se queda como está: cola, reintentos, límite diario y adaptadores. Cambia cómo lo usa la carga.

Recomendadas:
1. Menos consultas por invitación.
2. Ritmo por minuto configurable (`MAIL_RATE_PER_MINUTE`, limitador de BullMQ), aparte de `MAIL_DAILY_LIMIT`: los SMTP institucionales limitan por minuto.

No hace falta: cambiar de proveedor ni tocar adaptadores.
