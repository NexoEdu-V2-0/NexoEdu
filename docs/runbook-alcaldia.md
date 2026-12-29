# Operación de NexoEdu en la Alcaldía

Guía de instalación, actualización y recuperación en un servidor Linux con PostgreSQL y Redis locales. Para una instalación nueva sigue los pasos 1 a 6. Si ya hay datos, empieza por [actualización](#7-actualizar-y-volver-a-la-versión-anterior) o [recuperación](#8-recuperar-en-un-servidor-limpio).

Antes de abrir el servicio, registra el responsable, la versión aprobada, el dominio, las IP de administración, el destino de los respaldos, el custodio de las claves y los plazos de retención acordados con la Alcaldía. Si la base va en otro servidor, detén este procedimiento hasta validar TLS con verificación de certificado y la conectividad privada.

## 1. Preparar el servidor

- Confirma que la Alcaldía admite Docker. Parte de 4 GB de RAM y dimensiona el disco para base, imágenes, archivos de campañas, logs y dos versiones de la aplicación. Mide el consumo durante el ensayo.
- Instala Docker Engine con Compose v2, Git, Bash, OpenSSL, curl, jq, cron y age. Sincroniza el reloj para MFA. Comprueba DNS IPv4, salida a GitHub, registros de imágenes y paquetes, y Brevo por HTTPS. Si el servidor no tiene salida, prepara las imágenes fuera con la misma arquitectura y transfiérelas con `docker save` y `docker load`. Resuelve el envío de correo antes de habilitar usuarios.
- Permite SSH por llave solo desde las IP administrativas. Prueba una segunda sesión antes de desactivar contraseñas y acceso directo de root. Abre al público únicamente TCP 80 y 443. Verifica las reglas también desde fuera del servidor y revisa IPv6. No publiques 3000, 3001, 5432 ni 6379.
- En Debian o Ubuntu, un administrador prepara la cuenta de servicio una sola vez. El acceso al grupo Docker permite controlar el servidor. Resérvalo al personal autorizado.

```bash
sudo useradd --system --create-home --shell /bin/bash nexoedu
sudo usermod -aG docker nexoedu
sudo install -d -m 750 -o nexoedu -g nexoedu /opt/nexoedu /etc/nexoedu
sudo install -m 600 -o nexoedu -g nexoedu /dev/null /var/log/nexoedu-backup.log
sudo -iu nexoedu
docker info >/dev/null
docker compose version
df -h /opt
```

## 2. Preparar la versión y los secretos

Trabaja como `nexoedu`. Usa el tag publicado y aprobado para el despliegue. Si no existe, detente. Los Dockerfile y el SQL de permisos se leen desde el repositorio completo.

```bash
umask 022
read -rp 'Tag aprobado: ' version
git clone --branch "$version" --depth 1 https://github.com/NexoEdu-V2-0/NexoEdu.git /opt/nexoedu
cd /opt/nexoedu/deploy/alcaldia
git describe --tags --exact-match
git rev-parse HEAD
umask 077
install -m 600 .env.example .env
mkdir -p certs acme
chmod 755 certs acme
umask 022
```

Compara tag y commit con la entrega aprobada. En adelante ejecuta Compose desde `/opt/nexoedu/deploy/alcaldia`. Edita `.env` en una sesión privada según [el registro de variables](plans/contratos.md#9-variables-de-entorno-registro-acumulado).

| Configuración | Qué verificar |
|---|---|
| Versión | `NEXOEDU_VERSION` coincide con el tag. Conserva `COMPOSE_FILE=docker-compose.prod.yml`. |
| Base y Redis | Genera un valor independiente con `openssl rand -hex 32` para cada contraseña. Conserva las referencias de las URL. La API consulta con `nexoedu_runtime` y aprovisiona con `nexoedu_migrator`. |
| Sesiones y archivos | Genera por separado `JWT_ACCESS_SECRET` y `STORAGE_SIGNING_SECRET` con el mismo comando. Mantén almacenamiento local y respalda el volumen de archivos. |
| MFA | Usa `openssl rand -base64 32` para `MFA_ENCRYPTION_KEY`. Guarda una copia cifrada fuera del servidor. |
| Dominio | Mismo origen HTTPS sin barra final en `WEB_BASE_URL` y `CORS_ORIGINS`. Mantén `TRUST_PROXY=2`, `SWAGGER_ENABLED=false` y `ALLOW_DEMO_SEED=false`. |
| Correo | Configura Brevo, remitente verificado, clave y destinatario de alertas. Si `ALERT_EMAIL_TO` queda vacío se desactivan los avisos. |
| Primera instalación | Define `SEED_SUPERADMIN_EMAIL` y una contraseña única que cumpla la política. Retira ambos valores después del primer acceso. |

Nunca reutilices secretos de pruebas. Guarda el archivo cifrado fuera del equipo y evita imprimir la configuración completa en logs. Comprueba que no queden marcadores y valida sin mostrar valores.

```bash
grep -n '^[^#]*CHANGE_ME' .env | cut -d= -f1
stat -c '%a %U' .env
docker compose --profile deploy config --quiet
```

Continúa solo si la primera orden no imprime nada, el propietario es `nexoedu` con modo 600 y Compose termina correctamente.

## 3. Instalar TLS

El administrador coloca en `certs/` la cadena del dominio con sus intermedios en `fullchain.pem` y la clave en `privkey.pem`. Para Let's Encrypt, con el puerto 80 libre, sigue [la emisión inicial con Certbot](deploy.md#certificado-tls). Copia los archivos reales, evitando enlaces a rutas externas al contenedor.

```bash
cd /opt/nexoedu/deploy/alcaldia
sudo chown 101 certs/privkey.pem
sudo chmod 400 certs/privkey.pem
sudo chmod 644 certs/fullchain.pem
openssl x509 -in certs/fullchain.pem -noout -subject -dates
```

El proxy usa UID 101. Para renovar con el proxy activo, configura Certbot en modo webroot sobre `/opt/nexoedu/deploy/alcaldia/acme`. En el hook de despliegue copia ambos archivos, reaplica los permisos y ejecuta `docker compose exec -T proxy nginx -t && docker compose exec -T proxy nginx -s reload` desde la carpeta de Compose. Comprueba la nueva fecha de expiración desde un cliente.

## 4. Desplegar

Como usuario de servicio, ejecuta cada paso solo si el anterior terminó correctamente.

```bash
cd /opt/nexoedu/deploy/alcaldia
docker compose --profile deploy build &&
docker compose run --rm migrate &&
docker compose run --rm roles &&
docker compose up -d --wait &&
docker compose ps
```

En un volumen vacío, Postgres crea el migrador al inicializarse. El servicio `migrate` ejecuta Core, seed y migraciones de los colegios. Después `roles` aplica [roles.sql](../apps/api/prisma/sql/roles.sql) con psql sobre las tablas existentes. Repite ambos servicios en cada versión según el [ADR 0009](decisions/0009-roles-de-base-de-datos.md). Si fallan, conserva el error sin secretos y detén el despliegue antes de arrancar la API.

## 5. Verificar antes de habilitar tráfico

```bash
read -rp 'Dominio sin protocolo: ' domain
curl -sSI "http://$domain/"
curl -fsSI "https://$domain/"
(
  set -e
  body=$(mktemp)
  trap 'rm -f "$body"' EXIT
  status=$(curl -sS -o "$body" -w '%{http_code}' "https://$domain/api/health")
  test "$status" = 200
  jq -es '. == [{"status":"ok","db":"up"}]' "$body" >/dev/null
  docker compose exec -T api node --input-type=module -e '
    import assert from "node:assert/strict";
    const response = await fetch("http://127.0.0.1:3001/health", { redirect: "manual" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok", db: "up" });
  '
)
```

1. Comprueba la redirección 301 a HTTPS, el certificado válido, HSTS y que solo el proxy publique puertos. El bloque entre paréntesis termina con código cero cuando tanto el proxy como la API interna devuelven HTTP 200 y el JSON del [contrato de salud](plans/contratos.md#62-catálogo-de-endpoints). Si falla, mantén el servicio fuera de tráfico.
2. Entra como superadmin, completa MFA si corresponde y verifica el acceso al panel. Vacía los dos valores `SEED_SUPERADMIN_*` y actualiza la copia protegida del entorno.
3. En el ensayo usa un colegio ficticio, DANE único, barrio del catálogo y un buzón controlado. En producción usa únicamente un alta autorizada. Comprueba que el colegio pase de `PROVISIONING` a `ACTIVE`, que llegue la invitación y que el administrador pueda entrar. Si queda en `ERROR`, revisa el aprovisionamiento antes de reintentar sobre el mismo registro.
4. Registra fecha, versión, tiempos, resultado y problemas. Excluye datos personales, enlaces de activación, tokens y credenciales de la evidencia.

## 6. Respaldar y supervisar

Sigue [la preparación de HU-65](backup.md#preparar-una-sola-vez) para crear el usuario de lectura, montar el destino remoto y guardar `/etc/nexoedu/backup.env` con modo 600 y propietario `nexoedu`. En el servidor solo se necesita la clave pública de age para respaldar. Usa el archivo de Compose de producción y comprueba el montaje antes de cada copia.

```bash
(
  set -ea
  . /etc/nexoedu/backup.env
  mountpoint -q "$BACKUP_DIR" || { echo "Destino sin montar" >&2; exit 1; }
  /opt/nexoedu/deploy/scripts/backup.sh
)
```

Si el destino es un subdirectorio, ajusta la comprobación al punto de montaje real. Verifica la aparición del archivo `.dump.age` remoto. Programa en `crontab -e` de la cuenta de servicio con el reloj de cron en UTC (07:00 UTC equivale a 02:00 en Bogotá).

```cron
0 7 * * * (set -a && . /etc/nexoedu/backup.env && mountpoint -q "$BACKUP_DIR" && /opt/nexoedu/deploy/scripts/backup.sh || echo "ERROR en respaldo o montaje") >>/var/log/nexoedu-backup.log 2>&1
```

Comprueba al día siguiente el log y la fecha del archivo remoto. El script no alerta ni elimina copias antiguas. Asigna un responsable para revisar fallos y aplicar la retención acordada. Respalda por separado `uploads-data` y la configuración cifrada de la misma versión durante una pausa de escrituras. Ensaya la restauración antes de dar la copia por válida.

## 7. Actualizar y volver a la versión anterior

1. Anota tag y commit actuales. Acuerda una ventana, pausa el tráfico y detén escrituras con `docker compose stop proxy web api`. Mantén la base activa. Genera y verifica las copias del paso 6. Conserva imágenes, configuración y certificados anteriores.
2. Comprueba que `git status --short` esté limpio. Obtén el tag aprobado y revisa cambios de configuración y migraciones antes de cambiar de versión. Ejecuta las órdenes una a una y detente si cambia la versión mayor de Postgres hasta preparar una migración específica.

```bash
previous=$(git describe --tags --exact-match)
read -rp 'Nuevo tag aprobado: ' next
git fetch origin "refs/tags/$next:refs/tags/$next"
git diff HEAD "refs/tags/$next" -- .env.example docker-compose.prod.yml ../../apps/api/prisma
git switch --detach "refs/tags/$next"
```

3. Adapta el entorno sin sobrescribir secretos, actualiza `NEXOEDU_VERSION` y repite la validación y los pasos 4 y 5.
4. Si falla antes de migrar o se confirmó que el esquema sigue siendo compatible, vuelve con `git switch --detach "refs/tags/$previous"` tras asignar a `previous` el tag anterior registrado. Recupera el entorno anterior y ejecuta `docker compose up -d --wait` con las imágenes conservadas. Repite el paso 5.
5. Si una migración dejó datos incompatibles o se desconoce su estado, mantén el servicio cerrado y sigue el paso 8. Conserva la base afectada para diagnóstico. No borres volúmenes ni edites migraciones aplicadas.

## 8. Recuperar en un servidor limpio

Prepara los pasos 1 a 3 con la versión del respaldo y la clave MFA original. Recupera también los archivos de campañas en el volumen de esa instalación antes de abrir el servicio. Confirma con el responsable el punto de recuperación y las escrituras que podrían perderse.

```bash
docker compose --profile deploy build &&
docker compose up -d --wait db redis
```

Usa una base vacía y el rol `nexoedu_migrator` para que sea dueño de las tablas. Prepara la identidad de age en un medio temporal protegido según [la guía de restauración](backup.md#restaurar). Ejecuta desde la carpeta de Compose.

```bash
(
  set -e
  export COMPOSE_FILE_PATH="$PWD/docker-compose.prod.yml"
  export PGUSER=nexoedu_migrator
  read -rp 'Ruta del respaldo .dump.age: ' backup
  read -rp 'Ruta de la identidad privada de age: ' AGE_IDENTITY
  read -rsp 'Clave del migrador: ' PGPASSWORD
  echo
  export AGE_IDENTITY PGPASSWORD
  ../scripts/restore.sh "$backup"
)
```

Retira la identidad privada temporal de age incluso si falla el proceso. Si el script informa un error, detente y comprueba el estado de la base. Si termina correctamente, contrasta el número de colegios restaurados con el inventario. El script ya aplica permisos sobre los datos recuperados. Vuelve a aplicarlos tras las migraciones para cubrir cualquier tabla nueva.

```bash
docker compose run --rm migrate &&
docker compose run --rm roles &&
docker compose up -d --wait
```

Recrea el usuario de respaldo. Comprueba el acceso con MFA, los colegios y las imágenes. Repite los pasos 5 y 6 antes de redirigir tráfico.

## 9. Mantenimiento y diagnóstico

- **Secretos.** En una ventana sin escrituras, cambia las claves de PostgreSQL y migrador con `\password` en una sesión administrativa de psql y sincroniza el entorno. El script inicial solo corre con el volumen vacío. Para runtime cambia `RUNTIME_DB_PASSWORD` y ejecuta `docker compose run --rm roles`. Para Redis actualiza su contraseña y recrea Redis y API. Aplica el paso 5 después de cada cambio.
- **Sesiones y correo.** Sustituye las claves de JWT y firma de archivos considerando la invalidación de tokens y enlaces vigentes. Reemplaza la clave de Brevo, recrea la API, prueba el envío y revoca la anterior. Conserva la clave MFA hasta disponer de un procedimiento aprobado de recifrado o reinscripción. Actualiza las copias protegidas.
- **Logs y alertas.** Revisa `docker compose logs --since 30m --tail 100 api proxy` en una consola privada. Cada servicio rota hasta diez archivos de 20 MB. Acuerda la retención temporal y el acceso con la Alcaldía, incluyendo el log de respaldos. Verifica el buzón de alertas mediante una prueba controlada en ensayo.
- **Parches.** Cada mes revisa actualizaciones del sistema, Docker e imágenes fijadas. Prueba en aislamiento, revisa Trivy y despliega la versión aprobada con el paso 7. Comprueba espacio, vigencia de TLS y restaurabilidad de las copias.

| Síntoma | Primera comprobación |
|---|---|
| El proxy no arranca | Revisa cadena, acceso del UID 101 a la clave y disponibilidad de 80 y 443. |
| HTTPS devuelve 502 | Comprueba estado de web y API, luego salud interna. Si cambió la IP de web, reinicia el proxy. |
| La API rechaza el entorno | Revisa marcadores, longitud de secretos y formato de la clave MFA sin imprimir valores. |
| Fallan permisos tras migrar | Verifica propietario y salida de `roles`. No concedas superusuario a la API. |
| Carga rechazada con 413 | Comprueba el límite de la API de 5 MB y los 6 MB del proxy para incluir el formulario según el [ADR 0010](decisions/0010-despliegue-en-la-alcaldia.md). |

Si una comprobación crítica falla, conserva el servicio fuera de tráfico, registra el paso y el error depurado y comunica el incidente al responsable del despliegue.
