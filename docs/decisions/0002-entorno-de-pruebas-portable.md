# 0002 — Entorno de pruebas portable hacia los servidores de la Alcaldía

- **Estado:** Aceptada
- **Fecha:** 2026-12-08
- **Decide:** Habith (Scrum Master)
- **¿Se aparta del PDF de arquitectura?:** No. El PDF ya pide secretos fuera del repo y migraciones como proceso separado de la API.

## Contexto
Producción será en servidores de la Alcaldía, pero todavía no hay acceso y no se sabe si alojarán el front, el back, la base de datos o todo. Mientras tanto hay que trabajar y mostrar avances.

## Opciones
1. **Usar a fondo los servicios gestionados** (Supabase Auth/Storage, funciones de Vercel). Es rápido al inicio, pero el traslado obligaría a reescribir autenticación, almacenamiento y despliegue.
2. **Servicios gestionados solo como infraestructura genérica**: Vercel sirve el frontend, Render ejecuta un contenedor y Supabase es solo un PostgreSQL. Cuesta un poco más al inicio, pero mudarse es cambiar variables de entorno y apuntar contenedores a otro servidor.
3. **Esperar a la Alcaldía.** No es viable con la fecha límite.

## Decisión
Opción 2.
- **Frontend:** Vercel. ~~Next.js con `output: 'standalone'`~~ Desde el 9 dic, React + Vite (build estático) y Dockerfile con nginx; ver ADR 0011.
- **API:** Render, con el Dockerfile de `apps/api`.
- **BD:** Supabase solo como PostgreSQL vía `DATABASE_URL`. Sin Auth, Storage, Realtime, Edge Functions ni su SDK.
- Toda la configuración por variables de entorno con `.env.example`.
- Migraciones con el CLI de Prisma y el `TenantMigrationRunner` como paso de despliegue aparte.
- `docker-compose.yml` local para ensayar el despliegue completo.

## Consecuencias
- Traslado a la Alcaldía: `pg_dump`/`pg_restore` de la base completa (todos los schemas), correr los contenedores y cambiar variables. Sin cambios de código.
- Conexiones a Supabase: la API usa el pooler en modo transacción (puerto 6543) y las migraciones el pooler en modo sesión (puerto 5432), porque la conexión directa de Supabase es solo IPv6. En el servidor de la Alcaldía ambas variables apuntan al mismo PostgreSQL. Detalle en `docs/deploy.md`.
- El plan gratuito de Render duerme la API; aceptable para pruebas, no para la demo final.
- Hay que confirmar con la Alcaldía si su servidor admite Docker. Si no, los Dockerfiles documentan igual los pasos de instalación.
- El plan gratuito de Render bloquea la salida por SMTP (puertos 25, 465 y 587). El correo se envía por la API HTTP de Brevo (elegido el 8 dic; gratis hasta 300 correos al día) y el módulo de correo permite cambiar de proveedor (o volver a SMTP en la Alcaldía) solo con variables de entorno.
- El pooler en modo transacción reparte conexiones entre peticiones, así que la API nunca cambia el `search_path` de una conexión compartida. La estrategia por colegio la fija el spike de Prisma (HU-70).
