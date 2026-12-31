import { ConflictException, GoneException, NotFoundException } from '@nestjs/common';
import { ErrorCode } from '@nexoedu/shared';

/** 404 con el cuerpo del contrato cuando el colegio no existe. */
export function tenantNotFound(): NotFoundException {
  return new NotFoundException({
    statusCode: 404,
    code: ErrorCode.NOT_FOUND,
    message: 'No encontramos esa institución.',
  });
}

/** 404 cuando el usuario no es ni fue admin de ese colegio. */
export function adminNotFound(): NotFoundException {
  return new NotFoundException({
    statusCode: 404,
    code: ErrorCode.NOT_FOUND,
    message: 'No encontramos ese administrador en esta institución.',
  });
}

/** 409 con el cuerpo del contrato y un mensaje claro para el superadmin. */
export function conflict(message: string): ConflictException {
  return new ConflictException({ statusCode: 409, code: ErrorCode.CONFLICT, message });
}

/**
 * 410 al reenviar la invitación de un admin que ya activó su cuenta. Mismo
 * código que el reenvío de estudiantes, con un mensaje pensado para el superadmin.
 */
export function adminAlreadyActivated(): GoneException {
  return new GoneException({
    statusCode: 410,
    code: ErrorCode.TOKEN_EXPIRED_OR_USED,
    message: 'Ese administrador ya activó su cuenta; no hace falta reenviarle la invitación.',
  });
}
