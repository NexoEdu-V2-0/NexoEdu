# Modelo de amenazas (HU-72)

- **Estado:** revisado por Habith y Jorge el 11 de diciembre de 2026. Se actualiza cuando entre una historia que cambie el riesgo (campañas en S3, mapa en S4).
- **Método:** STRIDE simple. S = suplantación, T = alteración, R = repudio, I = fuga de información, D = denegación de servicio, E = elevación de privilegios.
- **Regla:** cada amenaza dice qué historia o criterio la cierra. Si no la cierra ninguna, queda como **riesgo aceptado** con su motivo.

## Qué protegemos

Datos personales de estudiantes, la mayoría **menores de edad** (Ley 1581 de 2012): identidad, documento, contacto, residencia, consentimiento del acudiente y ocupación de egresados. Lo más grave que puede pasar es que un colegio vea datos de otro o que los datos de un menor salgan del sistema.

## 1. Aislamiento entre colegios

| | Amenaza | Control | Lo cierra |
|---|---|---|---|
| E | Un admin cambia un id, un parámetro o una cabecera para leer otro colegio. | El colegio sale **solo** de la membresía (`TenantGuard`); el cliente nunca manda el schema. Sin contexto se deniega. | HU-18, HU-20 (suite de aislamiento) |
| I | Una consulta usa el schema equivocado por una conexión compartida. | Un `PrismaClient` por schema, sin `SET search_path` (ADR 0006). Nombre validado con `^tenant_[0-9a-f]{12}$`. | HU-19, HU-70 |
| I | Un estudiante adivina ids de otros estudiantes. | 404 en vez de 403 y verificación de dueño en cada servicio. | HU-11, HU-20 |
| E | El superadmin entra a un colegio sin motivo ni rastro. | `X-Tenant-Id` solo con acceso contextual vigente, auditado. MFA. | HU-21, HU-17 |
| I | Una caché o una métrica mezcla colegios. | Llaves de caché con el id del colegio. Las métricas distritales solo leen agregados, y en el distrito los conteos de 1 a 4 se muestran como "menos de 5". | HU-53, HU-55 |
| E | La API tiene más permisos de base de datos de los que necesita. | Rol de runtime sin `CREATE SCHEMA` ni DDL; otra credencial para migraciones. | HU-73 (ADR 0009) |

## 2. Datos de menores

| | Amenaza | Control | Lo cierra |
|---|---|---|---|
| I | Datos personales en logs, auditoría o mensajes de error. | Nada de datos personales ni tokens en `metadata` ni en logs; errores sin detalles internos. | HU-12, HU-67 |
| R | Nadie sabe quién vio o cambió un dato. | `AuditService` y `data_change_history` solo agregan, nunca editan. | HU-16, HU-32 |
| T | Se edita o se borra un consentimiento. | El repositorio de consentimientos no tiene métodos para editar ni borrar. | HU-31 |
| I | Se usan datos de un menor sin el consentimiento de su acudiente. | `ConsentGuard` bloquea al estudiante hasta que consienta, incluso cuando cambia la versión de la política. | HU-31 |
| I | Datos reales en el repo, en semillas o en capturas (lo que pasó en la v1). | Datos de prueba ficticios; secret scanning y push protection activos; credenciales de la v1 revocadas. | HU-01, HU-71, HU-69, HU-09 |
| I | Una exportación lleva fórmulas peligrosas a Excel. | `csvEscape` en todo CSV. | HU-37, HU-57 |
| — | **Pregunta abierta para la Alcaldía:** ¿cuánto tiempo se guardan los datos de un menor y de un egresado, y qué se borra o se anonimiza después? | Hasta tener la respuesta no se borra nada. | Pendiente de la Alcaldía |

## 3. Carga masiva

| | Amenaza | Control | Lo cierra |
|---|---|---|---|
| T | Un archivo malicioso disfrazado de `.xlsx`. | Se verifica extensión **y** firma; nunca va a disco; solo `exceljs` (el paquete `xlsx` está prohibido). | HU-37 |
| D | Un archivo gigante o con demasiadas filas tumba la API. | `IMPORT_MAX_FILE_MB`, `IMPORT_MAX_ROWS` y `@SensitiveThrottle`; en S3 pasa a una cola. | HU-37, HU-39 |
| T | La carga queda a medias y deja datos inconsistentes. | Staging y validación completa, y después una sola transacción todo o nada. | HU-38, ADR 0004, ADR 0008, ADR 0014 |
| T | Un Excel viejo pisa datos que los estudiantes ya actualizaron. | Advertencia fija antes de confirmar, e historial `IMPORT` con el valor anterior. | **Riesgo aceptado** (ADR 0014): el upsert hace falta para actualizar a los estudiantes en bloque, y lo perdido se recupera desde el historial. |
| E | Una carga mete un documento que pertenece a otro colegio. | El documento es único en `public`; si es de otro colegio, la fila da error. | HU-37, HU-38 |

## 4. Autenticación

| | Amenaza | Control | Lo cierra |
|---|---|---|---|
| S | Fuerza bruta o relleno de credenciales en el login. | Rate limit por IP, mensaje genérico, Argon2id y lista de contraseñas comunes. | HU-10, HU-12, HU-15 |
| S | Robo del refresh token (en la v1 vivía en `localStorage`). | Cookie `HttpOnly`, `Secure`, `SameSite=Strict`; rotación en cada uso, y si se reusa un token se revocan todas las sesiones. | HU-10 |
| S | Un JWT falsificado o con otro algoritmo. | HS256 fijo; se verifican `iss`, `aud` y `exp`; la API no arranca con un secreto de menos de 32 caracteres. | HU-10 |
| S | Robo de los enlaces de activación o de recuperación. | Token de 32 bytes, guardado solo como hash SHA-256, de un solo uso y con vencimiento. | HU-14, HU-15 |
| E | Una ruta nueva queda abierta por olvido. | Todo es privado por defecto (`@Public()` explícito) y los roles se revisan en el PR. | HU-11, HU-64 |
| S | Se compromete la cuenta del superadmin. | MFA ([`mfa.md`](mfa.md)) y alertas de eventos de seguridad. | HU-17, HU-74 |

## 5. Despliegue

| | Amenaza | Control | Lo cierra |
|---|---|---|---|
| I | Secretos en el repo o en la imagen de Docker. | Configuración solo por variables de entorno; secret scanning y push protection. | HU-01, HU-71 |
| T | Una dependencia o una imagen base comprometida. | CodeQL, dependency review, `pnpm audit`, `minimumReleaseAge`, Dependabot e imágenes con versión exacta. | HU-71 |
| I | Swagger expuesto en pruebas o en producción. | Swagger protegido. | HU-02 |
| T | Una migración rompe la base a mitad de camino. | Primero en pruebas (staging), todo o nada por colegio, y el despliegue se detiene si falla. | ADR 0014 (T2.0) |
| D | Render Free se duerme y los procesos programados no corren. | Se corren a mano en pruebas; en la Alcaldía corre el cron. | **Riesgo aceptado**: es el entorno de pruebas y no maneja datos reales. |
| I | En las pruebas (Vercel, Render, Supabase) los datos quedan en proveedores externos. | Solo datos ficticios en pruebas; los datos reales viven solo en los servidores de la Alcaldía. | **Riesgo aceptado** para pruebas (ADR 0002) |
| D/T | Servidor de la Alcaldía sin endurecer o sin respaldo. | Hardening, Nginx, respaldo y restauración probados, y un runbook. | HU-75, HU-65, HU-66 (ADR 0010) |

## Pendientes

- ~~**Retención de datos de menores:** Habith lleva la pregunta a la Alcaldía.~~ **Cerrada (13 dic 2026, Habith):** los datos se conservan siempre, por trazabilidad. No hay borrado por tiempo: un estudiante retirado, trasladado o egresado y un colegio desactivado quedan `INACTIVE` con sus datos, y el historial de cambios, el consentimiento y la auditoría solo se agregan (`contratos.md §3`).
- Revisar este documento al cerrar S3 (campañas) y S4 (mapa), y en la revisión OWASP de HU-64.
