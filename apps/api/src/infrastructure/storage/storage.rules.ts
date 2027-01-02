import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

// Solo aceptamos claves con la forma exacta que generamos nosotros. Así una clave
// con `..` o una ruta absoluta nunca llega al disco ni al proveedor S3.
const STORAGE_KEY =
  /^((campaigns\/(district|[0-9a-f-]{36})|logos\/[0-9a-f-]{36})\/[0-9a-f-]{36}\.webp|documents\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|webp))$/;

/** Indica si la clave tiene la forma `campaigns/<tenantId|district>/<uuid>.webp`,
 * `logos/<tenantId>/<uuid>.webp` o `documents/<tenantId>/<uuid>.(pdf|webp)`. */
export function isValidStorageKey(key: string): boolean {
  return STORAGE_KEY.test(key);
}

/**
 * Arma la clave aleatoria de la imagen de una campaña. El nombre original del archivo
 * no se guarda en ningún lado (ADR 0012).
 * @param owner id del colegio, o `district` para campañas distritales.
 */
export function buildCampaignImageKey(owner: string): string {
  return `campaigns/${owner}/${randomUUID()}.webp`;
}

/** Clave aleatoria del logo de un colegio (HU-26). */
export function buildLogoKey(tenantId: string): string {
  return `logos/${tenantId}/${randomUUID()}.webp`;
}

/** Clave aleatoria de un documento de campaña (HU-114): un PDF o una foto en WebP. */
export function buildDocumentKey(tenantId: string, extension: 'pdf' | 'webp'): string {
  return `documents/${tenantId}/${randomUUID()}.${extension}`;
}

/**
 * Los documentos pueden ser de menores: solo salen por la API, con sesión y auditoría,
 * nunca por un enlace firmado que cualquiera pueda reenviar (ADR 0019).
 */
export function isDocumentKey(key: string): boolean {
  return key.startsWith('documents/');
}

/** Firma HMAC-SHA256 (en hexadecimal) de la clave y el vencimiento. */
export function signStorageKey(key: string, exp: number, secret: string): string {
  return createHmac('sha256', secret).update(`${key}\n${exp}`).digest('hex');
}

/**
 * Arma el enlace firmado que sirve el adaptador `local`. Empieza por `/api` porque el
 * navegador siempre llama a la API por el mismo dominio del front.
 * @param nowMs hora actual en milisegundos (se recibe para poder probarlo).
 */
export function buildSignedPath(
  key: string,
  secret: string,
  ttlMinutes: number,
  nowMs: number,
): string {
  const exp = Math.floor(nowMs / 1000) + ttlMinutes * 60;
  return `/api/files/${key}?exp=${exp}&sig=${signStorageKey(key, exp, secret)}`;
}

/**
 * Revisa que el enlace no haya vencido y que la firma sea la nuestra. La comparación
 * es de tiempo constante para no filtrar la firma por diferencias de tiempo.
 * @param exp vencimiento en segundos Unix, tal como llegó en la URL.
 */
export function verifyStorageSignature(
  key: string,
  exp: number,
  sig: string,
  secret: string,
  nowMs: number,
): boolean {
  if (!Number.isInteger(exp) || exp * 1000 <= nowMs) return false;
  const expected = Buffer.from(signStorageKey(key, exp, secret), 'hex');
  const received = Buffer.from(sig, 'hex');
  // Buffer.from con hex inválido recorta el texto: comparamos el largo para no dar por buena una firma parcial.
  return received.length === expected.length && timingSafeEqual(received, expected);
}
