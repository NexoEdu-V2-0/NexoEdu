import {
  NOTIFICATION_BODY_MAX_LENGTH,
  NOTIFICATION_LINK_MAX_LENGTH,
  NOTIFICATION_TITLE_MAX_LENGTH,
  type NotificationType,
} from '@nexoedu/shared';

/** Lo que otro módulo le pasa a `NotificationsService` para avisarle a alguien. */
export interface NotifyInput {
  type: NotificationType;
  title: string;
  body: string;
  /** Ruta interna de la web (empieza por `/`). Sin enlace, `null` o se omite. */
  link?: string | null;
  /** Colegio al que pertenece el aviso; `null` si es del superadmin o no tiene colegio. */
  tenantId?: string | null;
}

/** La misma entrada, ya recortada y validada, lista para guardar. */
export interface NormalizedNotification {
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  tenantId: string | null;
}

/**
 * Cuántas filas se insertan por consulta en `notifyMany`. Mil es un número
 * cómodo: con ~2.000 elegibles son 2 consultas y nunca se acerca al límite de
 * parámetros de Postgres.
 */
export const NOTIFY_MANY_CHUNK_SIZE = 1000;

/**
 * Dice si un enlace es una ruta interna de la web. Solo se aceptan rutas que
 * empiezan por `/`: nada de `//host` (el navegador lo toma como otro sitio),
 * ni `/\host` (algunos navegadores lo tratan como `//`), ni esquemas como
 * `http:` o `javascript:`. Así una notificación nunca saca al usuario de la app.
 * @param link texto a revisar.
 */
export function isInternalLink(link: string): boolean {
  if (link.length === 0 || link.length > NOTIFICATION_LINK_MAX_LENGTH) return false;
  if (!link.startsWith('/') || link.startsWith('//') || link.startsWith('/\\')) return false;
  // Sin espacios ni caracteres de control (saltos de línea, tabuladores, etc.).
  // Se revisa código por código porque ESLint no deja usar \x00 en una regex.
  for (const character of link) {
    const code = character.charCodeAt(0);
    if (code <= 0x20 || code === 0x7f || /\s/.test(character)) return false;
  }
  return true;
}

/**
 * Recorta los textos y revisa que la notificación sea válida antes de guardarla.
 * @param input datos que mandó el módulo que notifica.
 * @returns la notificación lista; `link` y `tenantId` vacíos quedan en `null`.
 * @throws Error si el título o el cuerpo están vacíos o se pasan del máximo, o si
 *   el enlace no es una ruta interna. Es un error de programación de quien llama
 *   (no llega input de usuarios aquí), por eso no es un error HTTP.
 */
export function normalizeNotificationInput(input: NotifyInput): NormalizedNotification {
  const title = input.title.trim();
  const body = input.body.trim();
  const link = input.link?.trim() || null;

  if (title.length === 0 || title.length > NOTIFICATION_TITLE_MAX_LENGTH) {
    throw new Error(`El título debe tener entre 1 y ${NOTIFICATION_TITLE_MAX_LENGTH} caracteres.`);
  }
  if (body.length === 0 || body.length > NOTIFICATION_BODY_MAX_LENGTH) {
    throw new Error(`El cuerpo debe tener entre 1 y ${NOTIFICATION_BODY_MAX_LENGTH} caracteres.`);
  }
  if (link !== null && !isInternalLink(link)) {
    throw new Error('El enlace debe ser una ruta interna que empiece por "/".');
  }

  return { type: input.type, title, body, link, tenantId: input.tenantId ?? null };
}

/**
 * Parte una lista en pedazos de máximo `size` elementos.
 * @param items lista original (no se modifica).
 * @param size tamaño de cada pedazo; debe ser mayor que 0.
 * @throws Error si `size` no es un entero positivo.
 */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (!Number.isInteger(size) || size < 1) {
    throw new Error('El tamaño del lote debe ser un entero positivo.');
  }
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    chunks.push(items.slice(start, start + size));
  }
  return chunks;
}
