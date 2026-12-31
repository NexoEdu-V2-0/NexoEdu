import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { ErrorCode, type ApiErrorBody } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';

/** Devuelve el mismo error para cualquier fallo de credenciales de inicio de sesión. */
export function invalidCredentials(): UnauthorizedException {
  return unauthorized(ErrorCode.INVALID_CREDENTIALS, 'Correo o contraseña incorrectos.');
}

/**
 * 401 del login de un estudiante retirado. Solo se usa después de comprobar su
 * contraseña: así nadie averigua con un correo ajeno si esa persona se retiró.
 */
export function accountWithdrawn(): UnauthorizedException {
  return unauthorized(
    ErrorCode.ACCOUNT_WITHDRAWN,
    'Tu institución registró tu retiro. Podrás entrar cuando tu nueva institución te matricule.',
  );
}

/** Devuelve el error de sesión inválida con el identificador de la petición. */
export function invalidSession(): UnauthorizedException {
  return unauthorized(ErrorCode.UNAUTHORIZED, 'La sesión no es válida.');
}

/** 401 del segundo paso del login: código errado, vencido o ya usado. */
export function mfaCodeInvalid(): UnauthorizedException {
  return unauthorized(ErrorCode.MFA_CODE_INVALID, 'El código no es válido o ya venció.');
}

/** 429 cuando la cuenta acumuló demasiados códigos errados, vengan de la IP que vengan. */
export function mfaLockedOut(): HttpException {
  return new HttpException(
    {
      code: ErrorCode.RATE_LIMITED,
      message: 'Demasiados códigos errados. Espera unos minutos y vuelve a iniciar sesión.',
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

/** 409 al configurar o verificar un MFA que ya está activo. */
export function mfaAlreadyEnabled(): ConflictException {
  return new ConflictException({
    code: ErrorCode.MFA_ALREADY_ENABLED,
    message: 'La verificación en dos pasos ya está activa.',
  });
}

/** 409 al verificar sin haber hecho el setup. */
export function mfaNotSetUp(): ConflictException {
  return new ConflictException({
    code: ErrorCode.MFA_NOT_SET_UP,
    message: 'Primero configura la verificación en dos pasos.',
  });
}

/** 400 en `code` al activar: no es 401 para no confundirlo con una sesión vencida. */
export function invalidMfaCodeField(): BadRequestException {
  const message = 'El código no es válido o ya venció.';
  return new BadRequestException({
    code: ErrorCode.VALIDATION_FAILED,
    message,
    details: [{ field: 'code', message }],
  });
}

function unauthorized(code: ErrorCode, message: string): UnauthorizedException {
  const body: ApiErrorBody = {
    statusCode: 401,
    code,
    message,
    correlationId: RequestContext.get().correlationId,
  };
  return new UnauthorizedException(body);
}
