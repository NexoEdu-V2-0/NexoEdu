/**
 * Códigos de error que puede devolver la API en el cuerpo {@link ApiErrorBody}.
 *
 * Cuando se agregue un código nuevo, se hace en este archivo (contratos.md
 * exige que los `ErrorCode` nuevos vayan en el mismo PR que los usa).
 */
export const ErrorCode = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  TOKEN_EXPIRED_OR_USED: 'TOKEN_EXPIRED_OR_USED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  /**
   * 409: se pidió configurar el MFA y ya está activo. Desactivarlo solo se puede
   * con el script de soporte, que queda auditado.
   */
  MFA_ALREADY_ENABLED: 'MFA_ALREADY_ENABLED',
  /** 409: se intentó verificar un código sin haber iniciado la configuración. */
  MFA_NOT_SET_UP: 'MFA_NOT_SET_UP',
  /** 401: en `POST /auth/login/mfa`, el código está mal, venció o ya se usó. */
  MFA_CODE_INVALID: 'MFA_CODE_INVALID',
  CONSENT_REQUIRED: 'CONSENT_REQUIRED',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  STUDENT_DOCUMENT_TAKEN: 'STUDENT_DOCUMENT_TAKEN',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  RATE_LIMITED: 'RATE_LIMITED',
  IMPORT_TOO_MANY_ROWS: 'IMPORT_TOO_MANY_ROWS',
  IMPORT_INVALID_TEMPLATE: 'IMPORT_INVALID_TEMPLATE',
  IMPORT_FILE_TOO_LARGE: 'IMPORT_FILE_TOO_LARGE',
  IMPORT_NOT_CONFIRMABLE: 'IMPORT_NOT_CONFIRMABLE',
  /**
   * 409: el lote no se puede reintentar porque no está FAILED por WORKER_ERROR (falló por
   * un conflicto de datos, sigue en proceso o ya terminó) o, al reenviar sus invitaciones,
   * porque todavía no está IMPORTED.
   */
  IMPORT_NOT_RETRYABLE: 'IMPORT_NOT_RETRYABLE',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  FILE_TYPE_NOT_ALLOWED: 'FILE_TYPE_NOT_ALLOWED',
  CAMPAIGN_LIMIT_REACHED: 'CAMPAIGN_LIMIT_REACHED',
  CAMPAIGN_ALREADY_STARTED: 'CAMPAIGN_ALREADY_STARTED',
  CAMPAIGN_NOT_DRAFT: 'CAMPAIGN_NOT_DRAFT',
  SYSTEM_CAMPAIGN_LOCKED: 'SYSTEM_CAMPAIGN_LOCKED',
  /** 409: la campaña no puede pasar de etapa (sin publicar, ya va en la última o alguien la movió antes). */
  CAMPAIGN_STAGE_CONFLICT: 'CAMPAIGN_STAGE_CONFLICT',
  /** 409: el documento de la campaña no admite ese cambio (ya lo revisaron, ya lo devolvieron o venció). */
  CAMPAIGN_DOCUMENT_CONFLICT: 'CAMPAIGN_DOCUMENT_CONFLICT',
  REMINDER_TOO_SOON: 'REMINDER_TOO_SOON',
  /**
   * 409: ya hay un cálculo de métricas corriendo (cron, `metrics:run` o
   * recalculate); se intenta de nuevo cuando termine.
   */
  METRICS_RUN_IN_PROGRESS: 'METRICS_RUN_IN_PROGRESS',
  /** 409: el estudiante ya tiene una solicitud de traslado o retiro sin responder. */
  EXIT_REQUEST_ALREADY_OPEN: 'EXIT_REQUEST_ALREADY_OPEN',
  /** 409: la solicitud ya fue aceptada, rechazada o cancelada. */
  EXIT_REQUEST_NOT_PENDING: 'EXIT_REQUEST_NOT_PENDING',
  /** 409: el estudiante ya está retirado, es egresado o no está activo para pedirlo. */
  STUDENT_NOT_WITHDRAWABLE: 'STUDENT_NOT_WITHDRAWABLE',
  /** 401 en el login: la contraseña es correcta, pero su colegio lo retiró. */
  ACCOUNT_WITHDRAWN: 'ACCOUNT_WITHDRAWN',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

/** Tipo de los valores posibles de {@link ErrorCode}. */
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/**
 * Forma estándar de cualquier error que devuelve la API.
 *
 * El `message` siempre va en español y nunca lleva detalles internos (sin
 * stack traces ni nombres de tablas); `details` es para errores de validación
 * campo a campo.
 */
export interface ApiErrorBody {
  /** Código HTTP de la respuesta (401, 404, 409, etc.). */
  statusCode: number;
  /** Código estable que el frontend puede usar para decidir qué mostrar. */
  code: ErrorCode;
  /** Mensaje en español, listo para mostrarle a la persona. */
  message: string;
  /** Id de correlación para rastrear el error en los logs. */
  correlationId: string;
  /** Detalle opcional. Su forma depende del código de error. */
  details?: unknown;
}
