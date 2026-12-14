import { GoneException } from '@nestjs/common';
import { ErrorCode } from '@nexoedu/shared';

/** Respuesta común para enlaces que ya no permiten activar una cuenta. */
export function invalidActivationLink(): GoneException {
  return new GoneException({
    code: ErrorCode.TOKEN_EXPIRED_OR_USED,
    message: 'El enlace no es válido o ya venció.',
  });
}
