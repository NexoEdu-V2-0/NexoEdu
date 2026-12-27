# 0016 — Almacenamiento S3 en lugar de Azure (Supabase Storage por S3 en pruebas)

- **Estado:** Propuesta
- **Fecha:** 2026-12-26
- **Decide:** Habith (Scrum Master) con el equipo; propuesta de Jorge
- **¿Se aparta del PDF de arquitectura?:** No (el PDF no habla de archivos subidos por usuarios).
- **Reemplaza:** la parte de Azure del ADR 0012. El resto del 0012 sigue vigente.

## Contexto
Queremos dejar de usar la cuenta de Azure. El entorno de pruebas (Render Free) sigue necesitando un almacenamiento persistente fuera del contenedor, porque el disco se borra en cada despliegue o reinicio. En `docker compose up` y en la Alcaldía el adaptador `local` ya resuelve el problema.

## Opciones
1. **Emuladores (LocalStack para Azure, Azurite):** sin cuenta externa / en Render Free se reinician y pierden el disco. Descartados.
2. **MinIO propio:** compatible con S3 / el proyecto está en modo mantenimiento y necesitaría un disco que Render Free no da.
3. **Cloudflare R2:** compatible con S3 / al activarlo puede pedir un método de pago, y no queremos poner tarjeta.
4. **Backblaze B2:** compatible con S3, 10 GB gratis y sin tarjeta / una cuenta nueva que administrar.
5. **Supabase Storage por protocolo S3:** 1 GB gratis, sin tarjeta y ya tenemos la cuenta / las imágenes quedan en el mismo proyecto que la base.

## Decisión
Un adaptador S3 genérico (`@aws-sdk/client-s3`) y, en pruebas, la opción 5.

- **`StorageService`** queda con dos adaptadores según `STORAGE_PROVIDER`: `s3` y `local`. El adaptador `s3` es el **único** archivo del repo que importa el SDK de AWS.
- **En pruebas:** bucket privado `campaign-images`, con límite de 2 MB y solo `image/webp`. Las imágenes se ven con URLs firmadas (SigV4) que vencen en `STORAGE_SIGNED_URL_TTL_MINUTES`.
- **`local`** no cambia y sigue siendo el de `docker compose up` y la Alcaldía.
- **Excepción explícita y acotada al ADR 0002 y a `AGENTS.md`:** Supabase Storage se permite **solo** por el protocolo estándar S3. Nada de `supabase-js`, RLS ni APIs propias de Supabase. Así, pasar a B2, R2, MinIO o AWS es cambiar `S3_ENDPOINT` y las llaves.
- Siguen igual del ADR 0012: validación de la imagen, `sharp` sin EXIF, claves aleatorias, URLs firmadas y el adaptador `local`.

## Consecuencias
- Cambia la dependencia: sale el SDK de Azure y entran `@aws-sdk/client-s3` y `@aws-sdk/s3-request-presigner`.
- Las llaves S3 de Supabase dan acceso total a todos los buckets del proyecto, así que viven solo en Render.
- El plan gratis da 1 GB.
- Si el proyecto gratis de Supabase se pausa, la base y las imágenes se caen juntas.
- Las imágenes que ya estaban en Azure no se migran: son datos de prueba y se vuelven a subir.
- Cambia la CSP de la web (`img-src`) al dominio del proyecto de Supabase.
