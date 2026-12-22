# Respaldo y restauración (HU-65)

Un respaldo que nunca se ha restaurado no cuenta como respaldo. Aquí está cómo se hace, cómo se restaura y la
prueba que se hizo.

## Qué se respalda

`deploy/scripts/backup.sh` saca con `pg_dump` el schema `public` y todos los `tenant_*` (un schema por colegio),
lo cifra con [`age`](https://github.com/FiloSottile/age) y lo deja como `nexoedu-<fecha UTC>.dump.age`.
Los datos nunca quedan sin cifrar en disco.

**No van en el respaldo** y hay que guardarlos aparte:

| Qué | Por qué importa |
|---|---|
| El `.env` del servidor | Sin la misma `MFA_ENCRYPTION_KEY`, el superadmin no puede usar su segundo factor en la base restaurada. |
| La clave privada de `age` | Sin ella los respaldos no se pueden abrir. **No puede estar en el servidor de la base.** |
| El volumen `uploads-data` | Ahí están las imágenes de las campañas (`STORAGE_PROVIDER=local`). |
| Los usuarios de Postgres | `pg_dump` de una base no incluye roles. `migrate` y `roles` recrean los de la aplicación; el usuario de respaldo se vuelve a crear a mano. |

## Preparar una sola vez

1. Instalar `age` en el servidor (`apt install age`).
2. **En otro equipo** (no en el servidor), crear el par de claves:

   ```bash
   age-keygen -o nexoedu-backup.key
   ```

   La línea `Public key: age1...` es la que va al servidor. El archivo `.key` se guarda en un lugar seguro y con
   una segunda copia.
3. Crear el usuario de respaldo. Solo puede leer (rol `nexoedu_backup`, ADR 0009):

   ```bash
   cd deploy/alcaldia
   docker compose exec db psql -h 127.0.0.1 -U postgres -d nexoedu
   ```

   ```sql
   CREATE ROLE nexoedu_respaldo LOGIN IN ROLE nexoedu_backup;
   \password nexoedu_respaldo
   ```

4. Montar en el servidor una carpeta que esté **en otra máquina** (por ejemplo, una carpeta de red).
5. Guardar la configuración en `/etc/nexoedu/backup.env`, con permisos 600:

   ```bash
   COMPOSE_FILE_PATH=/opt/nexoedu/deploy/alcaldia/docker-compose.prod.yml
   BACKUP_DIR=/mnt/respaldos-nexoedu
   AGE_RECIPIENT=age1...
   PGUSER=nexoedu_respaldo
   PGPASSWORD=...
   ```

## Hacer un respaldo

```bash
set -a; . /etc/nexoedu/backup.env; set +a
/opt/nexoedu/deploy/scripts/backup.sh
```

Todos los días con cron (7:00 UTC, 2:00 de la mañana en Bogotá):

```cron
0 7 * * * set -a; . /etc/nexoedu/backup.env; set +a; /opt/nexoedu/deploy/scripts/backup.sh >>/var/log/nexoedu-backup.log 2>&1
```

Si algo falla, el script termina con código distinto de 0, escribe `ERROR en el respaldo: ...` y no deja ningún
archivo. Hay que revisar el log: el script no manda avisos. No borra respaldos viejos; cuánto tiempo se guardan
lo decide quien administre el servidor.

## Restaurar

Siempre sobre una **base vacía**; el script se niega si ya hay tablas. En un servidor nuevo, con el `.env` listo:

```bash
cd deploy/alcaldia
docker compose --profile deploy build
docker compose up -d db redis          # base recién creada, sin correr `migrate`

export COMPOSE_FILE_PATH="$PWD/docker-compose.prod.yml"
export AGE_IDENTITY=/ruta/nexoedu-backup.key
export PGUSER=nexoedu_migrator
read -rsp 'Clave de nexoedu_migrator: ' PGPASSWORD; export PGPASSWORD; echo
../scripts/restore.sh /ruta/nexoedu-AAAAMMDDTHHMMSSZ.dump.age

docker compose run --rm migrate        # aplica migraciones más nuevas que el respaldo, si las hay
docker compose up -d
```

`restore.sh` descifra, restaura todo en una sola transacción y corre `roles.sql`. Al terminar, quitar la clave
privada del servidor y volver a crear `nexoedu_respaldo` (paso 3 de arriba).

## Sin Docker Compose (entorno de pruebas)

Sin `COMPOSE_FILE_PATH`, los scripts usan el `pg_dump` y el `psql` de la máquina y las variables normales de
Postgres (`PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`). El cliente debe ser de la misma versión
que el servidor o más nuevo. Para respaldar las pruebas se usa el **Session pooler** (puerto 5432) con un usuario
miembro de `nexoedu_backup` (en Supabase el nombre lleva `.<ref del proyecto>`).

## Si hay muchos colegios

`pg_dump` y la restauración bloquean todas las tablas en una sola transacción. Con cientos de colegios puede
salir `out of shared memory`; se arregla subiendo `max_locks_per_transaction` en Postgres.

## Prueba de restauración

| Fecha | Dónde | Datos | Resultado | Tiempo |
|---|---|---|---|---|
| 22 dic 2026 | `docker-compose.prod.yml` (Postgres 17.12) en local | Demo: 2 colegios, 400 estudiantes | Mismos conteos de filas en `public` y en cada colegio, y mismos índices, restricciones y triggers; la API arrancó y entraron un admin y un estudiante demo | Respaldo 0,6 s (264 KB) · restauración 1,4 s |

También se comprobó que falla sin dejar archivos o sin tocar la base: clave de Postgres mala, clave pública mal
escrita, usuario de la API o superusuario en vez del de respaldo, carpeta que no existe, un colegio sin permiso de
lectura, restaurar sobre una base con datos, clave privada equivocada y archivo cortado.
