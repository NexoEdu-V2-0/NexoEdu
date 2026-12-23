/** Reglas puras de los logs (HU-67): qué datos se agregan y cuáles se ocultan. */
import type { RequestContextData } from '../../common/context/request-context';

/** Datos de la petición que van en cada línea de log. */
export interface LogContextFields {
  correlationId?: string;
  tenantId?: string;
  userId?: string;
}

/**
 * Claves que nunca deben verse en un log (Ley 1581 y OWASP A09). pino no permite
 * comodines como `guardian*`, así que van una por una.
 */
const SENSITIVE_KEYS = [
  // Contraseñas: la del login y las de cambiarla.
  'password',
  'currentPassword',
  'newPassword',
  // Quien tenga un token o el secreto del MFA puede entrar como el usuario.
  // `code` (el código MFA) no va aquí: taparía también `err.code` (P2002,
  // ECONNREFUSED), que sirve para depurar, y los cuerpos nunca se registran.
  'token',
  'accessToken',
  'refreshToken',
  'mfaToken',
  'secret',
  'mfaSecret',
  // Datos que identifican a una persona.
  'email',
  'documentNumber',
  // Datos del acudiente de un menor.
  'guardian',
  'guardianFullName',
  'guardianDocumentNumber',
  'guardianDocumentType',
  'guardianRelationship',
];

/**
 * Rutas que pino reemplaza por `[REDACTED]`. Es una red de seguridad: la regla
 * sigue siendo no mandar datos personales al logger.
 */
export const REDACT_PATHS: string[] = [
  // Cabeceras con la sesión; `set-cookie` lleva la cookie de renovación (nx_refresh).
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  // La clave suelta y hasta dos niveles adentro (por ejemplo `body.user.email`).
  ...SENSITIVE_KEYS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`]),
];

/**
 * Saca del contexto de la petición lo que va en el log.
 * @param context contexto actual; `undefined` fuera de una petición.
 * @returns solo los campos que se conocen (objeto vacío sin contexto).
 */
export function logContextFields(context: RequestContextData | undefined): LogContextFields {
  if (!context) return {};
  const tenantId = context.tenant?.id ?? context.user?.tenantId;
  const userId = context.user?.id;
  return {
    correlationId: context.correlationId,
    ...(tenantId ? { tenantId } : {}),
    ...(userId ? { userId } : {}),
  };
}

/**
 * Rutas que llevan un secreto en la dirección: con el token de la invitación,
 * cualquiera que lea los logs podría activar la cuenta. No distingue mayúsculas
 * porque Express tampoco lo hace al buscar la ruta.
 */
const SECRET_PATHS = [/(\/auth\/activation\/).+/i];

/** Tapa todo lo que sigue al prefijo, para que no se escape con una `/` de más. */
function redactSecretPath(path: string): string {
  return SECRET_PATHS.reduce((result, secret) => result.replace(secret, '$1[REDACTED]'), path);
}

/**
 * Deja solo el método y la ruta de una petición. Se descarta lo que va después de
 * `?` porque las búsquedas (`?search=`) pueden traer un documento o un nombre, y
 * las cabeceras porque traen la sesión. Los tokens que van en la ruta se tapan.
 */
export function serializeRequest(request: { method?: string; url?: string }) {
  const path = request.url?.split('?', 1)[0];
  return { method: request.method, url: path && redactSecretPath(path) };
}

/** De la respuesta solo interesa el código HTTP: las cabeceras pueden traer cookies. */
export function serializeResponse(response: { statusCode: number | null }) {
  return { statusCode: response.statusCode };
}
