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
- Cuando terminan las invitaciones, llega una notificación in-app `IMPORT_FINISHED` (ya existe en HU-50) con el resumen: estudiantes creados y actualizados, invitaciones enviadas y con error.

### Resultado de la importación
- Mostrar los cambios reales: "X nuevos, Y actualizados y Z sin cambios", con Y = `updateCount - unchangedCount` (cuando el back agregue `unchangedCount`, ver la sección 2). Hoy dice "0 nuevos y 5.000 actualizados" aunque ninguno haya cambiado.

### Pantalla de descarga de la plantilla
- Hacer más grande y visible la recomendación de usar el Excel (no el CSV).
- Decir que el Excel trae una hoja "Instrucciones" que explica cómo llenar cada columna.

## 2. Back (Jorge, HU-39, S3)
- `POST /imports/:id/confirm` responde apenas termina la transacción (lote `IMPORTED`) y deja las invitaciones en la cola `imports`; no espera a que salgan.
- Emitir el token de activación en el worker, justo cuando el correo sale (no al confirmar ni al encolar), y hacer en bloque lo que se pueda (ver "Resumen" al final).
- Contadores en el lote para el progreso de las invitaciones. Se reusa `invitations_sent` (con `invitations_sent_at`), que ya existe en `import_batches` desde el PR #170; hoy cuenta las invitaciones entregadas al servicio de correo, y con HU-39 pasaría a contar las que de verdad salieron (ajustar su JSDoc en `@nexoedu/shared`). Nuevas solo `invitations_total` e `invitations_failed` (migración tenant nueva + campos en `ImportBatchSummary`; contrato primero).
- El front consulta `GET /imports/:id` cada pocos segundos mientras el lote esté `IMPORTING` o con invitaciones en curso.
- Al terminar las invitaciones: notificación `IMPORT_FINISHED` al admin que subió la carga.
- Contar los cambios reales al confirmar: hoy `updateCount` dice cuántas filas traen un documento que ya existe, aunque no cambien nada (en la segunda corrida salió "5.000 actualizados" sin ningún cambio). Agregar al lote `unchangedCount` (filas UPDATE que no cambiaron, que el servicio ya detecta para no tocarlas) y llenarlo en la misma transacción del confirm (columna nueva en `import_batches` con migración tenant + campo en `ImportBatchSummary`; contrato primero). `updateCount` sigue igual para el diálogo previo, que avisa cuántos se podrían sobrescribir (ADR 0014).

### ¿Qué pasa si falla una invitación?
- Hoy: se registra en el log (sin datos personales) y se audita `MAIL_FAILED`; la carga sigue `IMPORTED` y el admin reenvía desde el estudiante.
- Propuesta: cada invitación usa los reintentos de la cola de correo (3, con espera creciente; HU-49). Si el límite diario se agota, la invitación se reprograma para el día siguiente (eso no es error). Si agota los reintentos, cuenta en `invitations_failed` y se audita `MAIL_FAILED`.
- El resumen y la notificación dicen cuántas fallaron, con el botón de reintentar del lote (ver abajo).
- Nunca se revierte la carga por una invitación fallida: los datos ya son correctos y la cuenta queda pendiente de activar.

### Saber cuáles invitaciones no salieron y retomarlas
- Hoy no se puede: si la petición se corta (como el 16 dic, 3.628 de 5.000), nada registra a quién le faltó la invitación. La lista solo marca `pendingActivation` por estudiante (la columna existe, pero no hay filtro), y eso no distingue "nunca se invitó" de "se invitó y no ha activado". En la prueba, los 5.000 aparecen igual.
- Propuesta: guardar el estado de la invitación por fila del lote (pendiente, enviada, fallida). Puede ser una tabla `import_invitations` o reusar `import_rows` sin borrarlas hasta terminar las invitaciones (ojo: son datos de menores y hoy se borran al importar).
- `POST /imports/:id/invitations/retry` vuelve a encolar solo las pendientes o fallidas del lote. Así se puede retomar si la API se reinicia, y el worker de HU-39 también retoma solo.
- En la lista de estudiantes, filtro "pendientes de activar", y en el detalle del lote, "N invitaciones sin enviar" con el botón de reintentar.

### Límite diario de Brevo (decisión de Habith)
- `MAIL_DAILY_LIMIT=300` (plan gratis de Brevo): 5.000 invitaciones tardan **17 días** en salir.
- El enlace de activación vence a las **72 h** y hoy se emite al encolar: lo que salga desde el día 4 llega vencido. Arreglo: emitir el token cuando el correo va a salir (en el worker), no al confirmar.
- Opciones: subir de plan en el proveedor, invitar por tandas, o que el colegio active a los estudiantes de otra forma.
- En la Alcaldía lo normal es su propio correo institucional (Microsoft 365 o Google Workspace del dominio .gov.co, o su servidor de correo) por el adaptador `smtp`. El límite lo pone ese servidor, no Brevo, así que `MAIL_DAILY_LIMIT` y el envío pausado (correos por minuto) deben quedar configurables.

### Optimizar cada invitación (HU-39)
- Hoy cada invitación hace ~5 consultas: membresía, usuario, token, encolar y auditoría. La confirmación ya conoce colegio, correos y userId: sobran membresía y usuario; tokens y auditoría `STUDENT_INVITED` en bloque (`createMany`).
- Todo lo de esta sección sirve con cualquier proveedor (console, smtp o brevo): nada depende de una API exclusiva de Brevo (ADR 0002, portabilidad).

## 3. Plantilla (Habith, HU-36)
- Ya se normaliza: tipo de documento, género y documento en mayúsculas (al documento también se le quitan puntos, espacios y guiones); correo en minúsculas; localidad, barrio, grado y por_graduarse sin importar mayúsculas, tildes ni espacios de más.
- Falta normalizar el **grupo**: hoy es texto libre y "11A", "11 a" y "11-A" quedan como tres grupos distintos. Propuesta: mayúsculas, sin espacios ni guiones ("11 a" → "11A", "9-2" → "92"), máximo 10 caracteres; y explicarlo en la hoja "Instrucciones" con ejemplos.
- Nombres y apellidos: quitar los dobles espacios internos.
- Al cambiar la normalización del grupo, revisar que el alta individual (HU-27) y la edición (HU-29/HU-41) usen la misma regla, para que no haya dos formatos.

## Resumen: optimizaciones del envío de invitaciones (prioridad)
El servicio de correo (HU-49) se queda como está: cola, reintentos, límite diario y adaptadores. Cambia cómo lo usa la carga.

Necesarias (HU-39):
1. Sacar las invitaciones de la petición de confirmar: trabajo "invitar lote X" en la cola.
2. Emitir el token de activación cuando el correo sale (en el worker), no al encolar. Evita enlaces vencidos (72 h) cuando el límite diario retrasa días; arregla también el alta individual.
3. Estado de cada invitación del lote + `POST /imports/:id/invitations/retry` para retomar pendientes o fallidas.

Recomendadas:
4. Menos consultas por invitación (sin buscar de nuevo membresía y usuario; auditoría en bloque).
5. Ritmo por minuto configurable (`MAIL_RATE_PER_MINUTE`, limitador de BullMQ), aparte de `MAIL_DAILY_LIMIT`: los SMTP institucionales limitan por minuto.

No hace falta: cambiar de proveedor ni tocar adaptadores.
