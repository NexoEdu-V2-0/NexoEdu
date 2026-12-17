# Despliegue de NexoEdu

Este documento explica cómo corre NexoEdu en el **entorno de pruebas** y cómo
repetirlo en cualquier otro servidor (por ejemplo, el de la Alcaldía).
La decisión de fondo está en el ADR 0002 (entorno de pruebas portable).

## Resumen

| Pieza | Dónde corre en pruebas | Qué se despliega | Cuándo |
|---|---|---|---|
| Web (`apps/web`) | Vercel | Build estático de React + Vite | Cada push a `develop`, y un preview por cada PR |
| API (`apps/api`) | Render (plan Free, Docker) | `apps/api/Dockerfile` | Lo dispara GitHub Actions después de migrar |
| Base de datos | Supabase (solo como PostgreSQL) | Migraciones de Prisma | GitHub Actions, antes de desplegar la API |

La rama que se despliega es **`develop`**. `main` queda para demos y para la Alcaldía.

## Variables de entorno

Los valores reales **nunca** van al repositorio: viven en el panel de cada servicio
o en los secretos de GitHub. Cada app documenta las suyas en su `.env.example`.

| Dónde | Variable | Valor en pruebas |
|---|---|---|
| Render | `DATABASE_URL` | Supabase, *Transaction pooler* (puerto 6543) |
| Render | `CORS_ORIGINS` | URL de Vercel y el patrón de sus previews, separados por coma |
| Render | `NODE_ENV` | `production` (ya viene en `render.yaml`) |
| Render | `SWAGGER_ENABLED` | `true` en pruebas (ya viene en `render.yaml`); `false` en producción |
| Render | `SWAGGER_USER` y `SWAGGER_PASSWORD` | Usuario y contraseña para entrar a `/docs`; sin ellos Swagger queda apagado |
| Render | `MAIL_PROVIDER` | `console` hasta tener Brevo listo; luego `brevo` (ver [`mail.md`](mail.md)) |
| Render | `MAIL_FROM` y `BREVO_API_KEY` | Remitente verificado en Brevo y su API key (secreta) |
| Render | `MAIL_DAILY_LIMIT` | `300` (ya viene en `render.yaml`) |
| GitHub, environment `pruebas` | `DIRECT_URL` | Supabase, *Session pooler* (puerto 5432) |
| GitHub, environment `pruebas` | `RENDER_DEPLOY_HOOK_URL` | Deploy Hook del servicio en Render |

### ¿Por qué dos URLs de base de datos?

- **`DATABASE_URL` (pooler de transacciones):** la API hace muchas consultas cortas.
  El pooler reparte pocas conexiones reales entre todas, y así no se agota el límite
  de conexiones del plan gratis.
- **`DIRECT_URL` (pooler de sesión):** las migraciones necesitan una conexión que dure
  toda la operación, y con el pooler de transacciones fallan.
  No usamos la "conexión directa" de Supabase porque solo funciona por IPv6, y ni
  Render ni GitHub Actions salen por IPv6.
- En un PostgreSQL propio, sin pooler, las dos variables pueden tener la misma URL.

## Cómo se despliega la API

`.github/workflows/deploy-api.yml` se ejecuta con cada push a `develop` que toque la API:

1. `pnpm --filter api db:migrate:core` (`prisma migrate deploy` del schema `public`) aplica las migraciones pendientes con `DIRECT_URL`.
2. `pnpm --filter api db:seed` carga los catálogos (idempotente).
3. `pnpm --filter api db:migrate:tenants` aplica las migraciones pendientes al schema de cada colegio (ACTIVE, PROVISIONING y ERROR) y muestra una tabla con el resultado de cada uno. Si un colegio falla, el paso falla (después de intentar con todos) y no se despliega. Tiene un candado: si otra ejecución está corriendo, espera 10 s y sale con error.
4. `psql "$DIRECT_URL" -f apps/api/prisma/sql/roles.sql` deja al día los permisos de `nexoedu_runtime` (ADR 0009): colegios y tablas nuevas, y tablas de solo agregar. Solo corre si existe el secreto `RUNTIME_DB_PASSWORD`.
5. Si todo salió bien, llama al Deploy Hook de Render, que construye la imagen y la publica.

En Render el auto-deploy está **apagado** a propósito: si Render desplegara solo,
la API nueva podría arrancar antes de que existan las tablas que necesita.
Si la migración falla, la API anterior sigue funcionando.

> La API **nunca** migra al arrancar. Migrar es un paso aparte del despliegue.

## Documentación de la API (Swagger)

La API publica su documentación OpenAPI en `/docs` (interfaz interactiva) y
`/docs-json` (especificación en JSON). La controla `SWAGGER_ENABLED`:

- **Pruebas:** `true`, para que el equipo pruebe los endpoints desde el navegador,
  protegido con `SWAGGER_USER` y `SWAGGER_PASSWORD` (el navegador pide usuario y contraseña).
- **Producción (Alcaldía):** `false`, para no exponer las rutas internas.
- Si no se define, se publica en desarrollo y se oculta cuando `NODE_ENV=production`.
- Con `NODE_ENV=production`, si está en `true` pero faltan `SWAGGER_USER` o
  `SWAGGER_PASSWORD`, la API lo apaga y deja un aviso en el log. Nunca queda abierto.

## Previews por PR

- **Web:** Vercel crea una URL de preview en cada PR y la comenta en GitHub. El preview
  usa la API de pruebas compartida.
- **API:** no tiene preview. Necesitaría su propia base de datos; si todos compartieran
  la de pruebas, las migraciones de un PR sin aprobar romperían la base del equipo.

## Configuración inicial (una sola vez)

### 1. Supabase

1. Crear el proyecto `nexoedu-pruebas` en la región **East US (North Virginia)**.
   Guardar la contraseña de la base en un gestor de contraseñas.
2. *Project Settings → Data API*: **desactivarla**. Supabase expone por defecto las
   tablas por HTTP; como solo lo usamos como PostgreSQL, apagarla evita que una tabla
   quede legible desde internet.
3. Botón **Connect**: copiar la cadena *Transaction pooler* (para `DATABASE_URL`) y la
   *Session pooler* (para `DIRECT_URL`), reemplazando `[YOUR-PASSWORD]`.

### 2. Render

1. *New → Blueprint* y elegir este repositorio: Render lee `render.yaml`.
2. Pegar `DATABASE_URL` y `CORS_ORIGINS` cuando los pida.
3. En el servicio: *Settings → Deploy Hook*, copiar la URL (es secreta: quien la tenga
   puede disparar despliegues).
4. Correo: seguir [`mail.md`](mail.md#configurar-brevo-en-render) para crear la cuenta de Brevo
   y pasar `MAIL_PROVIDER` a `brevo`.

### 3. GitHub

1. *Settings → Environments → New environment* `pruebas`.
2. Agregar los secretos `DIRECT_URL` y `RENDER_DEPLOY_HOOK_URL`.

### 4. Vercel

1. *Add New → Project* e importar el repositorio.
2. *Root Directory*: `apps/web`. *Framework Preset*: Vite (también lo dice `apps/web/vercel.json`). Vercel detecta pnpm solo.
3. No hace falta ninguna variable. `apps/web/vercel.json` reenvía `/api/*` a la URL de Render y manda el resto de rutas a `index.html`. Si cambia la URL de la API, se cambia ahí con un commit.
4. *Settings → Environments → Production*: rama `develop`.

### 5. Rol de la API con mínimo privilegio (HU-73, ADR 0009)

La API no usa el usuario `postgres`: usa `nexoedu_runtime`, que no puede crear ni borrar tablas y solo puede agregar filas a la auditoría y a los consentimientos. Se configura una sola vez, en este orden:

1. Generar una contraseña larga (por ejemplo `openssl rand -base64 32 | tr -d '/+='`) y guardarla en el gestor de contraseñas.
2. Correr el script contra Supabase con la cadena de `DIRECT_URL` (session pooler, usuario `postgres.<ref>`), desde una máquina con `psql`:

   ```bash
   psql "$DIRECT_URL" -v ON_ERROR_STOP=1 \
     -v runtime_password='<contraseña>' -v migrator_role=postgres \
     -f apps/api/prisma/sql/roles.sql
   ```

   El editor SQL de Supabase no sirve porque no entiende las variables de `psql`.
3. Probar la conexión antes de tocar Render. El usuario lleva el ref del proyecto (formato de Supavisor) y se usa el *Transaction pooler* (6543):

   ```bash
   psql "postgresql://nexoedu_runtime.<ref>:<contraseña>@<host-del-pooler>:6543/postgres" -c 'SELECT count(*) FROM public.tenants'
   ```

   También debe fallar `CREATE TABLE public.x (id int)` con `permission denied`.
4. GitHub → *Settings → Environments → pruebas*: crear el secreto `RUNTIME_DB_PASSWORD` con la misma contraseña, para que cada despliegue vuelva a correr `roles.sql`.
5. Render → servicio de la API → *Environment*: cambiar `DATABASE_URL` por la cadena del paso 3. `DIRECT_URL` se queda como está. Guardar y esperar el redespliegue.
6. Verificar `GET /health` y un login en la web. Si algo falla, se vuelve a poner la `DATABASE_URL` anterior en Render y la API queda como antes; el rol no estorba.

Para rotar la contraseña: se corre el paso 2 con la nueva y se actualizan el secreto y Render.

## Imágenes de campañas (Azure)

Las imágenes de las tarjetas de campaña (HU-76, ADR 0012) se guardan en Azure Blob Storage cuando la API corre en Render, porque el disco de Render se borra en cada despliegue. Con `docker compose up` y en la Alcaldía se usa `STORAGE_PROVIDER=local` y un volumen, sin cuenta de Azure.

1. En el portal de Azure, crea una **cuenta de almacenamiento** (rendimiento estándar, redundancia local `LRS`).
2. Dentro de ella, crea un contenedor llamado `campaign-images` con nivel de acceso **Privado (sin acceso anónimo)**.
3. En *Claves de acceso*, copia la **cadena de conexión** (`key1`). Es un secreto: no la pegues en el repo, en chats ni en el PR.
4. En Render, en las variables de la API: `STORAGE_PROVIDER=azure` (ya viene en `render.yaml`) y `AZURE_STORAGE_CONNECTION_STRING` con la cadena. `AZURE_STORAGE_CONTAINER`, `STORAGE_SIGNED_URL_TTL_MINUTES` y `CAMPAIGN_IMAGE_MAX_MB` ya traen su valor.
5. Con `NODE_ENV=production` la API no arranca si falta `STORAGE_PROVIDER`.
6. Para que el navegador pueda mostrar las imágenes, la CSP (`img-src`) tiene que incluir `https://<cuenta>.blob.core.windows.net`. En Vercel se escribe ese dominio en `apps/web/vercel.json` (no es secreto: ya viene en cada `imageUrl`); en la imagen Docker de la web se pasa en `STORAGE_PUBLIC_ORIGIN`.
7. Pon la cadena de conexión en Render **antes** de mergear: con `STORAGE_PROVIDER=azure` y sin cadena, la API no arranca.

## Alertas y reinicio automático (HU-74)

- **Render:** `healthCheckPath: /health` (en `render.yaml`). Si el health check falla,
  Render reinicia el servicio solo.
- **Docker / Alcaldía:** el `HEALTHCHECK` del Dockerfile consulta `/health` y marca la API
  como `unhealthy` (se ve en `docker ps` y en los logs). `restart: unless-stopped` en
  `docker-compose.yml` la vuelve a levantar si el proceso se cae. Ojo: Docker solo no
  reinicia un contenedor `unhealthy` que sigue vivo. A propósito **no** hacemos que la API
  se cierre sola cuando falla `/health`: es más difícil de entender y puede dejarla
  reiniciándose en bucle.
- **Alertas por correo:** se configuran con las variables `ALERT_*` (ver `apps/api/.env.example`).
  Sin `ALERT_EMAIL_TO` las alertas quedan apagadas.

## Llevarlo a otro servidor (Alcaldía)

Sin cambiar código:

1. Base: `pg_dump` de Supabase y `pg_restore` en su PostgreSQL (todos los schemas).
2. Migraciones: `docker build -f apps/api/Dockerfile --target migrator -t nexoedu-migrate .`
   y correrla con `DIRECT_URL` (y `SEED_SUPERADMIN_*` si aplica). Corre `scripts/migrate-all.sh`:
   migraciones Core, seed y migraciones de cada colegio, en ese orden. Después, `roles.sql`
   con `-v migrator_role=nexoedu_migrator` (ADR 0009), y la API con `DATABASE_URL` como `nexoedu_runtime`.
3. API y web: construir las imágenes con sus Dockerfiles y correrlas con sus variables.
   La imagen de la web es nginx con el build de Vite: sirve la app en el puerto 3000 y
   reenvía `/api/` a la URL de `API_URL` (por ejemplo `http://api:3001`, sin barra final).
4. `docker-compose.yml` en la raíz muestra cómo encajan las piezas y sirve de ensayo local:
   `docker compose up --build`.

## Limitaciones del plan gratis

- Render apaga la API tras 15 minutos sin tráfico y tarda cerca de un minuto en
  despertar. Antes de una demo, abrir la web un minuto antes.
- Supabase pausa los proyectos gratis tras unos días sin actividad; se reactivan desde el panel.
- Render no permite `preDeployCommand` en el plan gratis; por eso las migraciones van en GitHub Actions.
