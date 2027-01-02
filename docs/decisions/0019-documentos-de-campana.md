# 0019 — Documentos de campaña: quién los ve y cuándo se borran

- **Estado:** Aceptada
- **Fecha:** 2027-01-02
- **Decide:** Habith
- **¿Se aparta del PDF de arquitectura?:** No

## Contexto

Algunas campañas de una institución necesitan un papel, por ejemplo la autorización del acudiente para una salida. Hacerlo por correo obliga a saltar entre el correo y NexoEdu, así que la institución deja el documento en la campaña y el estudiante lo devuelve ahí mismo (HU-114).

Esos archivos pueden traer datos y firmas de menores y de sus acudientes (Ley 1581). Nuestra regla de conservar los datos siempre (`contratos.md §3.1`) no encaja: cuando la campaña termina, el archivo ya cumplió su propósito.

## Opciones

1. **Conservar los archivos siempre:** no hay que programar nada, pero se acumulan documentos de menores sin necesidad.
2. **Borrar todo, también el registro:** no queda prueba de que la institución lo recibió y lo aprobó.
3. **Borrar solo el archivo después de un plazo** y conservar el registro.

## Decisión

La opción 3.

- El archivo que subió el estudiante se borra **90 días** después del cierre de la campaña o de la fecha límite del documento, lo que pase de último. Queda el estado, quién lo revisó y cuándo.
- El documento que dejó la institución no se borra: es un formato en blanco.
- Solo lo ven el propio estudiante y los administradores de su institución. El superadmin no, ni en modo soporte.
- Nunca se entrega con una URL firmada, que cualquiera podría reenviar: lo descarga la API, con sesión, y queda en la auditoría cuándo lo abre la institución.

Es la única excepción a la regla de conservar los datos. El borrado corre con `DOCUMENT_PURGE_CRON` o a mano con `documents:purge`.

## Consecuencias

- En pruebas (ADR 0016) el bucket debe aceptar también `application/pdf` y archivos de hasta 5 MB.
- Si nadie programa el borrado, los archivos se quedan: en la Alcaldía `DOCUMENT_PURGE_CRON` viene puesto en el `.env` de ejemplo.
- Antes de usarlo con estudiantes reales, la política de tratamiento de datos debe mencionar estos documentos.
