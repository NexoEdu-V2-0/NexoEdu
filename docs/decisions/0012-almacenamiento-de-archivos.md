# 0012 — Almacenamiento de archivos: imágenes de campañas en Azure Blob Storage

- **Estado:** Aceptada
- **Fecha:** 2026-12-10
- **Decide:** Habith (Scrum Master) con el equipo
- **¿Se aparta del PDF de arquitectura?:** No (el PDF no habla de archivos subidos por usuarios). Agrega una tecnología a la lista cerrada del 9 dic, con aprobación de Habith.
- **Historia:** HU-76 (NEXOEDU-343), Sprint 3

## Contexto
Las tarjetas de campañas llevan una imagen (HU-76). Es el primer archivo que suben los usuarios y que hay que guardar de forma permanente: el Excel de la carga masiva se procesa y se descarta.

En pruebas no tenemos disco propio: Render Free borra el disco del contenedor en cada despliegue, y Supabase solo se usa como PostgreSQL (ADR 0002), así que Supabase Storage está descartado. En la Alcaldía, en cambio, sí habrá disco del servidor. Necesitamos algo que sirva en los dos entornos sin reescribir las campañas.

Las imágenes las suben adultos (admin del colegio o superadmin), pero el sistema maneja datos de menores (Ley 1581), así que una imagen subida por error con una foto o un documento no puede quedar expuesta a cualquiera.

## Opciones
1. **Guardar la imagen en PostgreSQL (`bytea`):** sin servicios nuevos / infla la base, los backups y cada consulta de campañas; la API tendría que servir cada imagen.
2. **Disco del contenedor:** simple / en Render se pierde en cada despliegue. Sirve solo para local y para la Alcaldía.
3. **Azure Blob Storage detrás de un servicio propio, con adaptador local:** persistente en pruebas, contenedor privado con URLs firmadas (SAS), y en la Alcaldía se cambia a disco con una variable / una cuenta y una dependencia nuevas.

## Decisión
Opción 3.

- **`StorageService`** en `apps/api/src/infrastructure/storage/`, con dos adaptadores que se eligen con `STORAGE_PROVIDER`:
  - `azure`: Azure Blob Storage con `@azure/storage-blob`. Es el **único** archivo del repo que importa el SDK.
  - `local`: carpeta del contenedor montada como volumen de Docker (`STORAGE_LOCAL_DIR`). Es el valor por defecto fuera de `production`, así `docker compose up` funciona sin cuenta de Azure, y es la opción natural en los servidores de la Alcaldía. Con `NODE_ENV=production` la variable es obligatoria y la API no arranca si falta: en Render el disco se borra en cada despliegue y un `local` por olvido perdería las imágenes sin avisar.
- **Contenedor privado:** sin lectura pública y sin listado. Ver una imagen requiere una **URL firmada** de solo lectura, para ese único archivo, que vence en `STORAGE_SIGNED_URL_TTL_MINUTES` (60 por defecto). La API la genera al responder una campaña, solo a quien puede ver esa campaña. En el adaptador `local` la API firma un enlace propio (`GET /files/:key?exp&sig`, HMAC con `STORAGE_SIGNING_SECRET`) para que el front funcione igual.
- **Quien sube no cambia nada:** el navegador manda la imagen a la API (`multipart`), y la API la guarda con sus credenciales. El front nunca habla con Azure para subir ni recibe credenciales.
- **Validación en el servidor:** JPG, PNG o WebP de hasta `CAMPAIGN_IMAGE_MAX_MB` (2). El tipo se detecta por el contenido del archivo, no por la extensión ni por el `Content-Type`. La imagen se vuelve a codificar con **`sharp`**, que además borra los metadatos EXIF (como el GPS de la foto). Se guarda con nombre aleatorio: `campaigns/<tenantId|district>/<uuid>.webp`. El nombre original no se guarda en ningún lado.
- **Credenciales solo en variables de entorno** (`AZURE_STORAGE_CONNECTION_STRING`), nunca en el repo ni en la imagen de Docker.

## Consecuencias
- Dos dependencias nuevas en la API: `@azure/storage-blob` y `sharp`. Las aprobó Habith el 10 dic.
- Las tablas `campaigns` (tenant) y `public.district_campaigns` agregan `image_key` (texto, opcional). Se guarda la clave, nunca la URL firmada, porque esa vence.
- La CSP de la web (`vercel.json` y la plantilla de nginx) tiene que permitir `img-src` del dominio `https://<cuenta>.blob.core.windows.net` en pruebas. Con el adaptador `local` basta `'self'`, porque las imágenes llegan por `/api/files/...`.
- En Render hay que agregar las variables de Azure (ver `contratos.md §9`). En la Alcaldía: `STORAGE_PROVIDER=local` y un volumen con backup, o su propio almacenamiento si escriben otro adaptador. Las campañas no se tocan.
- Riesgo aceptado: la URL firmada es válida mientras no vence. Quien la copie puede abrirla durante esa hora, pero no puede listar ni ver otras imágenes.
- Si más adelante hay otros archivos (por ejemplo, exportaciones grandes), se reutiliza el mismo `StorageService`.
