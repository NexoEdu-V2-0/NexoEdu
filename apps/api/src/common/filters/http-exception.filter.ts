import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { ErrorCode, type ApiErrorBody } from '@nexoedu/shared';
import { AlertService } from '../../infrastructure/alerts/alert.service';

/** Mensaje genérico en español para cada código, cuando el error no trae uno propio. */
const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_FAILED: 'La solicitud no es válida.',
  TOKEN_EXPIRED_OR_USED: 'El enlace no es válido o ya venció.',
  INVALID_CREDENTIALS: 'Correo o contraseña incorrectos.',
  UNAUTHORIZED: 'Debes iniciar sesión.',
  FORBIDDEN: 'No tienes permiso para hacer esto.',
  MFA_ALREADY_ENABLED: 'La verificación en dos pasos ya está activa.',
  MFA_NOT_SET_UP: 'Primero configura la verificación en dos pasos.',
  MFA_CODE_INVALID: 'El código no es válido o ya venció.',
  CONSENT_REQUIRED: 'Debes aceptar la política vigente de la institución.',
  NOT_FOUND: 'No encontramos lo que buscas.',
  CONFLICT: 'El registro ya existe o choca con otro.',
  STUDENT_DOCUMENT_TAKEN: 'Ya existe un estudiante con ese documento.',
  EMAIL_TAKEN: 'Ya existe una cuenta con ese correo.',
  RATE_LIMITED: 'Hiciste demasiadas solicitudes. Intenta de nuevo en un minuto.',
  IMPORT_TOO_MANY_ROWS: 'El archivo tiene más filas de las permitidas.',
  IMPORT_INVALID_TEMPLATE:
    'El archivo no usa la plantilla oficial. Descárgala y vuelve a intentarlo.',
  IMPORT_FILE_TOO_LARGE: 'El archivo es demasiado grande.',
  FILE_TOO_LARGE: 'El archivo es demasiado grande.',
  FILE_TYPE_NOT_ALLOWED: 'Ese tipo de archivo no está permitido.',
  IMPORT_NOT_CONFIRMABLE: 'Esta carga no se puede confirmar en este momento.',
  IMPORT_NOT_RETRYABLE: 'Esta carga no se puede reintentar.',
  CAMPAIGN_LIMIT_REACHED: 'La institución ya tiene 20 campañas abiertas.',
  CAMPAIGN_ALREADY_STARTED: 'La campaña ya empezó.',
  CAMPAIGN_NOT_DRAFT: 'Solo se pueden descartar los borradores.',
  SYSTEM_CAMPAIGN_LOCKED: 'Este campo de Graduados está protegido.',
  CAMPAIGN_STAGE_CONFLICT: 'La campaña no puede pasar de etapa.',
  CAMPAIGN_DOCUMENT_CONFLICT: 'El documento no admite ese cambio.',
  REMINDER_TOO_SOON: 'Espera 24 horas antes de volver a enviar un recordatorio.',
  METRICS_RUN_IN_PROGRESS: 'Ya hay un cálculo de indicadores en curso. Intenta cuando termine.',
  EXIT_REQUEST_ALREADY_OPEN: 'Ya hay una solicitud pendiente de respuesta.',
  EXIT_REQUEST_NOT_PENDING: 'Esta solicitud ya se respondió o se canceló.',
  STUDENT_NOT_WITHDRAWABLE: 'Este estudiante no se puede retirar.',
  ACCOUNT_WITHDRAWN:
    'Tu institución registró tu retiro. Podrás entrar cuando tu nueva institución te matricule.',
  INTERNAL_ERROR: 'Ocurrió un error inesperado. Intenta de nuevo más tarde.',
};

/**
 * Traduce un código HTTP al `ErrorCode` del contrato.
 * @param status código HTTP.
 * @returns el `ErrorCode` que le corresponde.
 */
export function errorCodeForStatus(status: number): ErrorCode {
  switch (status) {
    case 401:
      return ErrorCode.UNAUTHORIZED;
    case 403:
      return ErrorCode.FORBIDDEN;
    case 404:
      return ErrorCode.NOT_FOUND;
    case 409:
      return ErrorCode.CONFLICT;
    case 429:
      return ErrorCode.RATE_LIMITED;
    default:
      // Cualquier otro 4xx (400, 413, 415…) es un problema de la solicitud.
      return status < 500 ? ErrorCode.VALIDATION_FAILED : ErrorCode.INTERNAL_ERROR;
  }
}

/** Forma mínima de un error conocido de Prisma (P2002, P2025…). */
interface PrismaKnownError {
  name: string;
  code: string;
}

/** Indica si el error es un error conocido de Prisma, sin importar el cliente generado. */
function isPrismaKnownError(error: unknown): error is PrismaKnownError {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as PrismaKnownError).name === 'PrismaClientKnownRequestError' &&
    typeof (error as PrismaKnownError).code === 'string'
  );
}

/** Indica si un valor es un `ErrorCode` del contrato. */
function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && value in ErrorCode;
}

/**
 * Filtro global: cualquier error sale con el cuerpo `ApiErrorBody`
 * (contratos.md §6.1), con su `correlationId` y sin detalles internos.
 *
 * - Los `HttpException` que ya traen `code` (por ejemplo, los de validación o
 *   los de catálogos) se respetan tal cual.
 * - Prisma P2002 (duplicado) → 409 y P2025 (no existe) → 404, con un mensaje
 *   genérico: el error original trae nombres de tablas y columnas.
 * - Todo lo demás → 500 genérico. El detalle real va solo al log, junto con el
 *   `correlationId` para poder encontrarlo cuando alguien reporte el error.
 */
@Catch()
@Injectable()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpExceptionFilter');

  /** @param alerts cuenta los 5xx para avisar al equipo si se disparan. */
  constructor(private readonly alerts: AlertService) {}

  /** Convierte la excepción en la respuesta HTTP estándar. */
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    // El middleware de RequestContext ya puso este id en la cabecera de respuesta.
    const headerId = response.getHeader('x-correlation-id');
    const correlationId = typeof headerId === 'string' ? headerId : randomUUID();

    const body = this.toBody(exception, correlationId);
    if (body.statusCode >= 500) {
      const detail = exception instanceof Error ? exception.stack : String(exception);
      this.logger.error(
        `[${correlationId}] ${request.method} ${request.route?.path ?? '<ruta sin resolver>'}: ${detail}`,
      );
      // Sin await: la respuesta no espera al correo, y recordSecurityEvent nunca lanza.
      void this.alerts.recordSecurityEvent('SERVER_ERROR');
    }
    response.status(body.statusCode).json(body);
  }

  /** Arma el cuerpo de la respuesta según el tipo de error. */
  private toBody(exception: unknown, correlationId: string): ApiErrorBody {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const payload = exception.getResponse();
      // Errores que ya armamos nosotros con code, message y details.
      if (typeof payload === 'object' && payload !== null && 'code' in payload) {
        const own = payload as { code: unknown; message?: unknown; details?: unknown };
        if (isErrorCode(own.code)) {
          const message =
            typeof own.message === 'string' ? own.message : DEFAULT_MESSAGES[own.code];
          return { statusCode, code: own.code, message, correlationId, details: own.details };
        }
      }
      // Errores propios de Nest (ruta inexistente, 429 del throttler…): su
      // mensaje viene en inglés, así que usamos el nuestro.
      const code = errorCodeForStatus(statusCode);
      return { statusCode, code, message: DEFAULT_MESSAGES[code], correlationId };
    }

    if (isPrismaKnownError(exception) && exception.code === 'P2002') {
      return {
        statusCode: 409,
        code: ErrorCode.CONFLICT,
        message: DEFAULT_MESSAGES.CONFLICT,
        correlationId,
      };
    }
    if (isPrismaKnownError(exception) && exception.code === 'P2025') {
      return {
        statusCode: 404,
        code: ErrorCode.NOT_FOUND,
        message: DEFAULT_MESSAGES.NOT_FOUND,
        correlationId,
      };
    }

    return {
      statusCode: 500,
      code: ErrorCode.INTERNAL_ERROR,
      message: DEFAULT_MESSAGES.INTERNAL_ERROR,
      correlationId,
    };
  }
}
