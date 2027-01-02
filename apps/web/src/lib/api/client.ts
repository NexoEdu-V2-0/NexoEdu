import {
  CONTEXTUAL_ACCESS_HEADER,
  ErrorCode,
  type ApiErrorBody,
  type LoginResponse,
} from '@nexoedu/shared';
import { getSupportAccess } from '@/lib/support/support-store';
import { clear, getAccessToken, setAccessToken } from './token-store';

/**
 * Error que lanza {@link apiFetch} cuando la API responde con un código que no es 2xx.
 * Trae los mismos campos que el cuerpo estándar `ApiErrorBody` de la API.
 */
export class ApiError extends Error {
  /** Código HTTP de la respuesta. */
  readonly status: number;
  /** Código estable del error (`ErrorCode` de @nexoedu/shared). */
  readonly code: ErrorCode;
  /** Detalle opcional, por ejemplo los errores por campo de una validación. */
  readonly details: unknown;
  /** Id de correlación para buscar el error en los logs de la API. */
  readonly correlationId: string;

  /**
   * @param status Código HTTP de la respuesta.
   * @param body Cuerpo de error que devolvió la API.
   */
  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = 'ApiError';
    this.status = status;
    this.code = body.code;
    this.details = body.details;
    this.correlationId = body.correlationId;
  }
}

/** Opciones de {@link apiFetch}: las de `fetch` más `json` para mandar un cuerpo. */
export type ApiFetchInit = RequestInit & { json?: unknown };

// Si tres peticiones reciben 401 al mismo tiempo, las tres esperan esta misma
// promesa. Así sale un solo refresh: la API rota la cookie en cada refresh y un
// segundo refresh en paralelo llegaría con una cookie que ya no sirve.
let refreshInFlight: Promise<LoginResponse | null> | null = null;

/**
 * Llama a la API desde el navegador. Es la única forma de hacerlo en la web.
 *
 * Antepone `/api` a la ruta, agrega el access token y manda la cookie de sesión.
 * Si la API responde 401, renueva la sesión una vez y repite la petición; si
 * no se puede renovar, borra el token y manda a la persona al login.
 *
 * @param path Ruta de la API sin el prefijo `/api`, por ejemplo `/catalogs`.
 * @param init Opciones de `fetch`; `json` se serializa como cuerpo JSON.
 * @returns El cuerpo de la respuesta ya convertido de JSON (o `undefined` si es 204).
 * @throws {ApiError} Si la API responde con un error.
 */
export async function apiFetch<T>(path: string, init: ApiFetchInit = {}): Promise<T> {
  const response = await sendWithRenewal(path, init);
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/**
 * Descarga un archivo de la API (plantilla, `errors.xlsx`…) y lo guarda en el
 * equipo con el nombre que manda la API en `Content-Disposition`.
 *
 * Un `<a href="/api/...">` no sirve: esas rutas piden el access token en la
 * cabecera y un enlace no lo manda. Por eso se pide con el token, se convierte
 * en `Blob` y se dispara la descarga desde un enlace temporal.
 *
 * @param path Ruta de la API sin el prefijo `/api`, por ejemplo `/imports/template?format=csv`.
 * @param fallbackName Nombre del archivo si la API no manda uno.
 * @throws {ApiError} Si la API responde con un error.
 */
export async function apiDownload(path: string, fallbackName = 'archivo'): Promise<void> {
  const response = await sendWithRenewal(path, {});
  const blob = await response.blob();
  const name = fileNameFromDisposition(response.headers.get('content-disposition')) ?? fallbackName;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Trae un archivo de la API para mostrarlo en pantalla (la foto de un documento).
 * Como en {@link apiDownload}, un `<img src="/api/...">` no mandaría el token.
 *
 * @param path Ruta de la API sin el prefijo `/api`.
 * @throws {ApiError} Si la API responde con un error.
 */
export async function apiBlob(path: string): Promise<Blob> {
  return (await sendWithRenewal(path, {})).blob();
}

/**
 * Saca el nombre del archivo de una cabecera `Content-Disposition`.
 *
 * @param header Valor de la cabecera, por ejemplo `attachment; filename="errores.xlsx"`.
 * @returns El nombre, o `null` si no viene.
 */
export function fileNameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  // Primero la forma con tildes y espacios (filename*=UTF-8''…); luego la simple.
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1].trim());
    } catch {
      // Si viene mal codificado, probamos con la forma simple.
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain?.[1]?.trim() || null;
}

/**
 * Manda la petición y, si la API responde 401, renueva la sesión una vez y la
 * repite. Lo comparten {@link apiFetch} y {@link apiDownload}.
 *
 * @returns La respuesta ya revisada (2xx).
 * @throws {ApiError} Si la API responde con un error.
 */
async function sendWithRenewal(path: string, init: ApiFetchInit): Promise<Response> {
  const support = getSupportAccess();
  let response = await send(path, init);

  // Las rutas de /auth no se reintentan: un 401 en el login es una clave mala, y
  // un 401 en el propio refresh nos dejaría dando vueltas.
  if (response.status === 401 && !path.startsWith('/auth/')) {
    const renewed = await renewSession();
    if (!renewed) {
      clear();
      window.location.assign('/login');
      throw await toApiError(response);
    }
    sessionRenewedListener?.(renewed);
    response = await send(path, init);
  }

  if (!response.ok) {
    const error = await toApiError(response);
    // El colegio publicó otra política con la app abierta: la API bloquea al
    // estudiante hasta que la acepte. Avisamos para que la app lo lleve a /consent.
    if (error.status === 403 && error.code === ErrorCode.CONSENT_REQUIRED) {
      consentRequiredListener?.();
    }
    // El acceso venció o se cerró en otra pestaña. Solo si sigue siendo el mismo:
    // una respuesta atrasada no debe sacar de un acceso recién abierto.
    if (
      support &&
      isRead(init) &&
      support === getSupportAccess() &&
      error.status === 403 &&
      error.code === ErrorCode.FORBIDDEN
    ) {
      supportRejectedListener?.();
    }
    throw error;
  }
  return response;
}

// Quien quiere enterarse de un 403 CONSENT_REQUIRED. Solo hay uno: RequireAuth,
// que vive dentro del router y puede navegar a /consent.
let consentRequiredListener: (() => void) | null = null;

/**
 * Registra la función que se llama cuando la API responde 403
 * `CONSENT_REQUIRED` (contratos §8). La usa `RequireAuth`; pasa `null` para quitarla.
 *
 * @param listener Se llama sin argumentos, o `null` para dejar de escuchar.
 */
export function setConsentRequiredListener(listener: (() => void) | null): void {
  consentRequiredListener = listener;
}

// Quien quiere enterarse de que la API ya no acepta el modo soporte. Solo hay
// uno: el aviso del modo soporte, que saca a la persona del colegio.
let supportRejectedListener: (() => void) | null = null;

/**
 * Registra la función que se llama cuando una consulta en modo soporte recibe
 * 403 `FORBIDDEN`. La usa `SupportBanner`; pasa `null` para quitarla.
 *
 * @param listener Se llama sin argumentos, o `null` para dejar de escuchar.
 */
export function setSupportRejectedListener(listener: (() => void) | null): void {
  supportRejectedListener = listener;
}

// Quien quiere enterarse de las renovaciones que hace apiFetch por un 401.
// Solo hay uno: el SessionProvider, para reprogramar su temporizador.
let sessionRenewedListener: ((response: LoginResponse) => void) | null = null;

/**
 * Registra la función que se llama cuando {@link apiFetch} renueva la sesión
 * por un 401. La usa el `SessionProvider`; pasa `null` para quitarla.
 *
 * @param listener Recibe la respuesta del refresh, o `null` para dejar de escuchar.
 */
export function setSessionRenewedListener(
  listener: ((response: LoginResponse) => void) | null,
): void {
  sessionRenewedListener = listener;
}

/** El modo soporte es de solo consulta: la API lo rechaza en todo lo que no sea GET. */
function isRead(init: ApiFetchInit): boolean {
  return (init.method ?? 'GET').toUpperCase() === 'GET';
}

/** Arma y manda la petición con el token que haya en ese momento. */
function send(path: string, init: ApiFetchInit): Promise<Response> {
  const { json, headers: extraHeaders, ...rest } = init;
  const headers = new Headers(extraHeaders);

  const token = getAccessToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const support = getSupportAccess();
  if (support && isRead(init)) {
    headers.set(CONTEXTUAL_ACCESS_HEADER, support.tenantId);
  }

  let body = rest.body;
  if (json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(json);
  }

  // same-origin: la cookie de refresh solo viaja a nuestro propio dominio (/api).
  return fetch(`/api${path}`, { ...rest, headers, body, credentials: 'same-origin' });
}

/**
 * Pide un access token nuevo con la cookie de refresh y lo guarda en el token-store.
 *
 * Todas las renovaciones pasan por aquí (las de un 401 y las de la sesión) y
 * comparten la misma petición si llegan a la vez: la API rota la cookie en cada
 * refresh, y dos en paralelo harían que el segundo use una cookie ya revocada.
 *
 * @returns La respuesta del refresh, o `null` si no hay sesión válida.
 */
export function renewSession(): Promise<LoginResponse | null> {
  if (!refreshInFlight) {
    refreshInFlight = requestNewToken().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function requestNewToken(): Promise<LoginResponse | null> {
  try {
    const response = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'same-origin',
    });
    if (!response.ok) return null;
    const data = (await response.json()) as LoginResponse;
    setAccessToken(data.accessToken);
    return data;
  } catch {
    // Sin red o sin respuesta tratamos la sesión como perdida.
    return null;
  }
}

/**
 * Convierte una respuesta de error en {@link ApiError}. Si el cuerpo no es el
 * estándar (por ejemplo un 502 de Render en HTML), armamos uno genérico.
 */
async function toApiError(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => null);
  if (isApiErrorBody(body)) {
    return new ApiError(response.status, body);
  }
  return new ApiError(response.status, {
    statusCode: response.status,
    code: ErrorCode.INTERNAL_ERROR,
    message: 'No pudimos comunicarnos con el servidor. Intenta de nuevo.',
    correlationId: response.headers.get('x-correlation-id') ?? '',
  });
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.code === 'string' && typeof candidate.message === 'string';
}
