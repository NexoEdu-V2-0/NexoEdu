import { UnauthorizedException } from '@nestjs/common';
import { ErrorCode, type ApiErrorBody } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';

/** Devuelve el mismo error para cualquier fallo de credenciales de inicio de sesión. */
export function invalidCredentials(): UnauthorizedException {
  return unauthorized(ErrorCode.INVALID_CREDENTIALS, 'Correo o contraseña incorrectos.');
}

/** Devuelve el error de sesión inválida con el identificador de la petición. */
export function invalidSession(): UnauthorizedException {
  return unauthorized(ErrorCode.UNAUTHORIZED, 'La sesión no es válida.');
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
