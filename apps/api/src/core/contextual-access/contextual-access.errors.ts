import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import {
  CONTEXTUAL_ACCESS_REASON_MAX_LENGTH,
  CONTEXTUAL_ACCESS_REASON_MIN_LENGTH,
  ErrorCode,
} from '@nexoedu/shared';

/** Mensaje del motivo mal escrito; lo comparten el DTO y el servicio. */
export const REASON_LENGTH_MESSAGE = `El motivo debe tener entre ${CONTEXTUAL_ACCESS_REASON_MIN_LENGTH} y ${CONTEXTUAL_ACCESS_REASON_MAX_LENGTH} caracteres.`;

/** 400 cuando el motivo no cumple el largo. */
export function invalidReason(): BadRequestException {
  return new BadRequestException({
    statusCode: 400,
    code: ErrorCode.VALIDATION_FAILED,
    message: 'Hay datos inválidos en la solicitud.',
    details: [{ field: 'reason', message: REASON_LENGTH_MESSAGE }],
  });
}

/** 404 cuando el colegio no existe. */
export function schoolNotFound(): NotFoundException {
  return new NotFoundException({
    statusCode: 404,
    code: ErrorCode.NOT_FOUND,
    message: 'No encontramos esa institución.',
  });
}

/** 409 cuando el colegio no está en condiciones de consultarse. */
export function schoolNotActive(): ConflictException {
  return new ConflictException({
    statusCode: 409,
    code: ErrorCode.CONFLICT,
    message: 'Solo se puede entrar a una institución activa.',
  });
}
