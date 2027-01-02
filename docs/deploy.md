# Despliegue de NexoEdu

Este documento explica cómo corre NexoEdu en el **entorno de pruebas** y cómo
repetirlo en cualquier otro servidor (por ejemplo, el de la Alcaldía).
La decisión de fondo está en el ADR 0002 (entorno de pruebas portable).

## Resumen

| Pieza | Dónde corre en pruebas | Qué se despliega | Cuándo |
|---|---|---|---|
| Web (`apps/web`) | Vercel | Build estático de React + Vite | Cada push a `develop` (sin previews por PR) |
| API (`apps/api`) | Render (plan Free, Docker) | `apps/api/Dockerfile` | Lo dispara GitHub Actions después de migrar |
| Base de datos | Supabase (PostgreSQL; Storage solo por S3) | Migraciones de Prisma | GitHub Actions, antes de desplegar la API |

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
| Render | `MAIL_PROVIDER` | `brevo` (ver [`mail.md`](mail.md)); con `console` no llega ningún correo ni sale el enlace en el log |
| Render | `MAIL_FROM` y `BREVO_API_KEY` | Remitente verificado en Brevo y su API key (secreta) |
| Render | `MAIL_DAILY_LIMIT` | `300` (ya viene en `render.yaml`) |
| Render y Vercel | `PROXY_SHARED_SECRET` | La misma clave en los dos (ver [IP real del usuario](#ip-real-del-usuario)) |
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

- **Web:** desde el 23 dic no hay previews. `apps/web/vercel.json` tiene
  `git.deploymentEnabled` y solo despliega `develop`: el plan Hobby permite 100
  despliegues al día y cada push a cualquier rama gastaba uno, aunque solo tocara la
  API o los docs. El CI igual compila la web en cada PR; para ver un cambio antes de
  mergear se usa `pnpm dev` en local. Ojo: el *Ignored Build Step* de Vercel no sirve
  para esto, porque los builds que cancela también cuentan en el límite.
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
3. Agregar `PROXY_SHARED_SECRET` en *Settings → Environment Variables* (*Production*), con el mismo valor que en Render. `apps/web/vercel.json` reenvía `/api/*` a la URL de Render y manda el resto de rutas a `index.html`. Si cambia la URL de la API, se cambia ahí con un commit.
4. *Settings → Environments → Production*: rama `develop`.

#### IP real del usuario

La auditoría y el límite de peticiones necesitan la IP de quien hace la petición, y hay dos caminos hasta la API:

- **Directo a `onrender.com`:** la resuelve `TRUST_PROXY=3`, que cuenta los intermediarios de Render.
- **Por la web en Vercel:** hay un salto más, así que no sirve el mismo número. Vercel deja la IP como primera de `x-forwarded-for` (`x-real-ip` no llega a la API) y manda con ella la clave `PROXY_SHARED_SECRET`. La API solo cree en esa IP si la clave coincide, para que nadie la invente llamando directo.

Para crear la clave: `openssl rand -hex 32`. Se guarda solo en Vercel y en Render, nunca en el repo. Vercel lee la variable al desplegar, así que después de crearla o cambiarla hay que volver a desplegar la web.

Para comprobarlo, iniciar sesión en la web y abrir **Auditoría**: la IP del registro debe ser la misma que muestra una página como `whatismyip.com`.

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

## Imágenes de campañas (Supabase Storage por S3)

Las imágenes de las tarjetas de campaña (HU-76, ADR 0012 y 0016) se guardan en Supabase Storage, por su protocolo S3, cuando la API corre en Render, porque el disco de Render se borra en cada despliegue. Con `docker compose up` y en la Alcaldía se usa `STORAGE_PROVIDER=local` y un volumen, sin cuentas externas.

1. En el panel de Supabase, *Storage*: crea el bucket `campaign-images` **privado**, con límite de archivo de 5 MB y solo los tipos `image/webp` y `application/pdf` (el PDF es para los documentos de campaña, HU-114).
2. *Storage → Settings*: activa **S3 protocol connection**.
3. En la misma pantalla crea una **Access key** y copia el id y el secreto. Son secretos y dan acceso a todos los buckets del proyecto: no los pegues en el repo, en chats ni en el PR.
4. En Render, en las variables de la API: `S3_ACCESS_KEY_ID` y `S3_SECRET_ACCESS_KEY`. `STORAGE_PROVIDER=s3`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `STORAGE_SIGNED_URL_TTL_MINUTES` y `CAMPAIGN_IMAGE_MAX_MB` ya vienen en `render.yaml`.
5. Para que el navegador pueda mostrar las imágenes, la CSP (`img-src`) tiene que incluir `https://<proyecto>.supabase.co`. En Vercel se escribe ese dominio en `apps/web/vercel.json` (no es secreto: ya viene en cada `imageUrl`); en la imagen Docker de la web se pasa en `STORAGE_PUBLIC_ORIGIN`.
6. Pon las claves en Render **antes** de mergear: con `STORAGE_PROVIDER=s3` y sin ellas, la API no arranca.

## Alertas y reinicio automático (HU-74)

`GET /health` devuelve HTTP 200 y `{ "status": "ok", "db": "up" }` cuando PostgreSQL responde.
Si la consulta falla, la API devuelve HTTP 503 con `INTERNAL_ERROR` y el identificador de correlación.
En ese caso, comprueba la conectividad de la base antes de reiniciar la aplicación.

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

Todo está en `deploy/alcaldia/` y no hay que cambiar código. Las decisiones están en el ADR 0010; el paso a paso
completo del servidor (usuario, firewall, SSH, respaldos, parches) va en el runbook de HU-66. Cómo se respalda y se
restaura la base ya está en [`backup.md`](backup.md).

Se necesita Docker con Compose v2 (probado con la 2.40) y salida a internet para construir las imágenes.

1. Descargar el repositorio en el tag de la versión y entrar a la carpeta:

   ```bash
   git clone --branch v2.0.0 --depth 1 https://github.com/NexoEdu-V2-0/NexoEdu.git
   cd NexoEdu/deploy/alcaldia
   cp .env.example .env && chmod 600 .env
   ```

   En `.env` se reemplazan todos los `CHANGE_ME` por secretos nuevos, distintos a los de pruebas.
2. Poner el certificado en `certs/`: `fullchain.pem` y `privkey.pem` (ver abajo).
3. Desplegar. El orden es el mismo la primera vez y en cada actualización:

   ```bash
   docker compose --profile deploy build
   docker compose run --rm migrate
   docker compose run --rm roles
   docker compose up -d
   ```

4. Comprobar `https://<dominio>/api/health`, entrar como superadmin y dejar vacías `SEED_SUPERADMIN_EMAIL` y
   `SEED_SUPERADMIN_PASSWORD` en `.env`.

Si se traen datos de otra base con `pg_dump` y `pg_restore` (todos los schemas), tienen que quedar con
`nexoedu_migrator` como dueño; si no, las migraciones fallan. Ese paso todavía no está ensayado (HU-66).

Para ensayar solo las piezas en local, sin TLS ni endurecimiento, sigue sirviendo `docker compose up --build` en la raíz.

### Certificado TLS

El proxy corre con el usuario 101 (nginx), así que la clave tiene que ser suya:

```bash
sudo chown 101 certs/privkey.pem && sudo chmod 400 certs/privkey.pem
```

- **De la Alcaldía:** `fullchain.pem` es el certificado del dominio seguido de los intermedios, en ese orden.
- **Let's Encrypt:** el proxy no arranca sin certificado, así que el primero se pide con el proxy apagado:

  ```bash
  sudo certbot certonly --standalone -d <dominio>
  sudo cp -L /etc/letsencrypt/live/<dominio>/{fullchain,privkey}.pem certs/
  ```

  Después se renueva sin apagar nada, con `--webroot -w <ruta>/deploy/alcaldia/acme`. Cada renovación tiene que
  volver a copiar los dos archivos y ajustar el dueño (`--deploy-hook` de certbot).

Al cambiar el certificado se recarga nginx sin cortar el servicio: `docker compose exec proxy nginx -s reload`.

## Limitaciones del plan gratis

- Render apaga la API tras 15 minutos sin tráfico y tarda cerca de un minuto en
  despertar. Antes de una demo, abrir la web un minuto antes.
- Supabase pausa los proyectos gratis tras unos días sin actividad; se reactivan desde el panel.
- Render no permite `preDeployCommand` en el plan gratis; por eso las migraciones van en GitHub Actions.
