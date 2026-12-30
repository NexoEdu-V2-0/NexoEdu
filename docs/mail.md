# Correo de NexoEdu

Cómo sale un correo de la API, cómo se configura en cada entorno y por qué está hecho así (HU-49, NEXOEDU-61).

## Cómo funciona

```
StudentsService, ProvisioningService…
        │  mail.send({ to, template, data })
        ▼
   MailService ──(¿hay Redis?)──┬── sí → cola `mail` (BullMQ) → worker → límite diario → adaptador
                                └── no → adaptador directo
                                              │
                         console (log) · smtp (Mailpit) · brevo (API HTTP)
```

- **Quien envía solo conoce `MailService.send()`** (`contratos.md §7`). No sabe qué proveedor hay detrás ni si hay cola. Cambiar de Brevo al SMTP de la Alcaldía es cambiar `MAIL_PROVIDER`, sin tocar código.
- **Adaptadores** en `apps/api/src/infrastructure/mail/adapters/`:
  - `console`: escribe plantilla, destinatario y datos en el log. Solo para desarrollo: fuera de producción el log muestra el enlace de activación con su token. Con `NODE_ENV=production` escribe únicamente el nombre de la plantilla, así que nadie recibe el enlace: en un servidor hay que usar `brevo` o `smtp`. Para restablecimiento de contraseña nunca registra el enlace. Usa `smtp` con Mailpit para probar ese enlace en local.
  - `smtp`: `nodemailer` sin usuario ni TLS, pensado para Mailpit en local y en Docker.
  - `brevo`: `fetch` a `https://api.brevo.com/v3/smtp/email` con la cabecera `api-key` y 10 s de límite, sin SDK. Si Brevo responde con error, el mensaje solo lleva el código HTTP.
  - `smtp` y `brevo` nunca escriben en el log los datos ni los enlaces del correo.
- **Plantillas** en `apps/api/src/infrastructure/mail/templates/`: una función por `MailTemplate` que devuelve `{ subject, html, text }`. Todas usan el mismo diseño (`layout.ts`): HTML con estilos en línea, color de marca `#142334` y sin imágenes ni fuentes externas.
  - **Todo dato pasa por `escapeHtml()`**. El nombre de un colegio o el título de una campaña lo escribe una persona; sin escape podría meter etiquetas en el correo (la v1 tuvo XSS por esto).
  - Los enlaces solo se aceptan si empiezan por `http://` o `https://`; cualquier otra cosa queda como `#`.
  - Un dato que falta queda vacío, nunca como `undefined`.

| Plantilla | Datos (`data`) |
|---|---|
| `ADMIN_INVITATION` | `schoolName`, `activationUrl` |
| `STUDENT_INVITATION` | `schoolName`, `activationUrl` |
| `PASSWORD_RESET` | `resetUrl` |
| `CAMPAIGN_CONFIRMATION` | `campaignTitle`, `schoolName`, `emailMessage` (texto plano) |
| `CAMPAIGN_REMINDER` | `campaignTitle`, `schoolName`, `campaignUrl`, `endsAt` (sin `campaignTitle`: aviso de datos desactualizados, HU-51) |
| `SECURITY_ALERT` | `eventType`, `detail` |
| `EXIT_REQUEST_REJECTED` | `schoolName`, `decisionNote` (texto plano), `requestsUrl` |
| `STUDENT_WITHDRAWN` | `schoolName` |
| `STUDENT_REENROLLED` | `schoolName`, `loginUrl` (cuenta ya activa; si seguía pendiente, sale `STUDENT_INVITATION`) |

La confirmación de campaña se envía al correo de inicio de sesión del estudiante cuando su inscripción pasa a `UPDATED`. La inscripción ya está guardada cuando se intenta enviar o encolar el correo.

## Cola, reintentos y límite diario

- **Con Redis**, `send()` encola en `QUEUES.MAIL` y termina. Un worker en el mismo proceso de la API entrega el correo con **3 intentos** y espera exponencial (30 s, 60 s).
- **Sin Redis**, `send()` entrega directo y, si el proveedor falla, el error llega a quien llamó (provisioning lo usa para revocar el enlace). Así la API sigue funcionando sin Redis, como pide HU-04.
- **Límite diario** (`MAIL_DAILY_LIMIT`, 300 por defecto, que es lo que da gratis Brevo): el worker suma en el contador de Redis `mail:sent:<AAAA-MM-DD de Bogotá>`, que expira a las 48 h.
  - Si el correo pasa el límite, no se pierde: se reprograma para el día siguiente a las **00:05 de Bogotá**, sin gastar un intento.
  - Si la entrega falla, el cupo se devuelve.
  - Sin Redis no hay límite (anotado en `docs/context/DEBT.md`).
- `getPendingCount()` dice cuántos correos esperan: en cola o reprogramados por el límite. La carga masiva lo usa para pronosticar el cupo; sus `invitationsPending` salen de `import_invitations`. `getFailedCount()` dice cuántos agotaron los intentos. Los dos dan 0 sin Redis.

## Invitaciones de estudiantes (HU-39)

El trabajo de `STUDENT_INVITATION` viaja sin enlace, solo con ids (`tenantId`, `userId` y `batchId` si viene de una carga). Los módulos se enganchan con `registerTemplateHooks`:

- **auth** registra `prepare`: justo antes de enviar, y ya con cupo, revisa que la cuenta siga pendiente en ese colegio y emite el token. Si ya no hace falta, el correo se omite. Así el enlace no se vence esperando el límite diario. Si un intento falla, cierra ese token. Los trabajos viejos que ya traen `activationUrl` salen tal cual.
- **imports** anota cada resultado en `import_invitations` (`SENT`, `SKIPPED` o `FAILED`).

`POST /imports/:id/invitations/retry` reenvía las `FAILED` y las `PENDING` huérfanas solo si su trabajo ya no está en la cola y ninguna invitación del lote cambió en los últimos 5 minutos (así no se toma un lote que todavía se está enviando). Una `PENDING` queda huérfana, por ejemplo, si Redis se reinició. El id del trabajo es `invite-<batchId>-<userId>-<attempts>`.

## Qué pasa cuando un correo no sale

Con la cola, quien llama ya no se entera si Brevo falla después de encolar. Por eso, cuando se agota el **último** intento, el worker hace tres cosas:

1. Deja `MAIL_FAILED` en la auditoría, solo con la plantilla, sin destinatario ni datos.
2. Escribe un error en el log con la plantilla y el destinatario enmascarado.
3. Conserva el trabajo en la lista de fallidos de BullMQ (los últimos 500). `getFailedCount()` los cuenta.

La recuperación es reenviar la invitación (`POST /students/:id/resend-invitation` de HU-14, y el reenvío de admins de HU-24). Ese reenvío emite un token nuevo y anula el anterior. El aviso automático a una persona llega con las alertas de HU-74 (S3).

### Por qué el worker no usa `@Processor`

`@nestjs/bullmq` crea el worker siempre, aunque no haya Redis, y entonces llenaría el log de errores de conexión. Por eso `MailService` crea la `Queue` (en `onModuleInit`) y el `Worker` (en `onApplicationBootstrap`, con los hooks ya registrados) a mano, solo si `QueueService.isEnabled()`, y los cierra al apagar la API.

## Variables de entorno

| Variable | Para qué | Por defecto |
|---|---|---|
| `MAIL_PROVIDER` | `console`, `smtp` o `brevo` | `console` |
| `MAIL_FROM` | Remitente (`NexoEdu <correo>` o solo el correo). Obligatoria con `brevo` | `NexoEdu <no-reply@nexoedu.local>` |
| `SMTP_HOST`, `SMTP_PORT` | Servidor SMTP (solo `smtp`) | `localhost`, `1025` |
| `BREVO_API_KEY` | API key de Brevo, **secreta**. Obligatoria con `brevo` | — |
| `MAIL_DAILY_LIMIT` | Correos por día (hora de Bogotá) | `300` |
| `WEB_BASE_URL` | URL del front para los enlaces | `http://localhost:3000` fuera de producción |

Si `MAIL_PROVIDER=brevo` y falta `MAIL_FROM` o `BREVO_API_KEY`, la API no arranca. Es mejor fallar en el despliegue que dejar a los colegios sin invitaciones.

## Cómo se usa en cada entorno

- **Local con `pnpm dev`**: `MAIL_PROVIDER=console` (el correo sale en la consola) o `smtp` con `docker compose up -d mailpit` y la bandeja en http://localhost:8025.
- **`docker compose up`**: la API ya viene con `MAIL_PROVIDER=smtp` apuntando al contenedor `mailpit`. Todo correo se ve en http://localhost:8025 y no sale a internet.
- **CI**: `console`. No hace falta ninguna variable en GitHub.
- **Pruebas (Render)**: `brevo`, por la API HTTP, porque Render Free bloquea SMTP.
- **Alcaldía**: `brevo`, o el SMTP de la Alcaldía con `smtp`. Para un SMTP real con usuario y TLS hay que ampliar `SmtpMailAdapter`.

## Configurar Brevo en Render

1. Crear la cuenta en [brevo.com](https://www.brevo.com/) con el correo del equipo (plan gratis: 300 correos al día).
2. *Configuración → Remitentes, dominios e IPs → Remitentes → Agregar remitente* y confirmar el correo que llega. En pruebas se usa un Gmail del equipo; puede caer en spam. La Alcaldía debe dar su dominio para producción.
3. *SMTP y API → Claves API → Generar nueva clave*. Se muestra una sola vez; no se pega en el repo ni en el chat.
4. Render → servicio de la API → *Environment*: `BREVO_API_KEY` (la clave), `MAIL_FROM` (por ejemplo `NexoEdu <correo-verificado>`) y `MAIL_DAILY_LIMIT=300`. Se pueden cargar antes de desplegar este cambio: el código anterior las ignora.
5. Ya desplegado este cambio, cambiar `MAIL_PROVIDER` a `brevo`. `render.yaml` la deja con `sync: false` para que el panel mande.
6. Probar: crear un colegio de prueba (o reenviar una invitación) a un correo del equipo y confirmar que llega. En los logs de Render ya no debe aparecer el enlace de activación.
