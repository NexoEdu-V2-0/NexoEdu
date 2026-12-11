import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';
import { ErrorCode } from '@nexoedu/shared';

/** Un error de validación de un campo, tal como lo recibe el frontend. */
export interface FieldError {
  /** Ruta del campo, por ejemplo `guardian.email`. */
  field: string;
  /** Mensaje del validador para ese campo. */
  message: string;
}

/**
 * Aplana los errores de class-validator (que vienen en árbol cuando hay
 * objetos anidados) en una lista simple de campo y mensaje.
 * @param errors errores que entrega class-validator.
 * @param parent ruta del objeto padre, para armar `padre.hijo`.
 * @returns un error por cada regla que falló.
 */
export function toFieldErrors(errors: ValidationError[], parent = ''): FieldError[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.values(error.constraints ?? {}).map((message) => ({ field, message }));
    return [...own, ...toFieldErrors(error.children ?? [], field)];
  });
}

/**
 * Crea el ValidationPipe global de la API (contratos.md §6.1).
 *
 * - `whitelist` quita los campos que el DTO no declara.
 * - `forbidNonWhitelisted` además rechaza la petición si vienen campos de más:
 *   así nadie cuela un `role` o un `tenantId` en el body.
 * - `transform` convierte el body en la clase del DTO (y los números de la URL).
 *
 * @returns el pipe listo para `app.useGlobalPipes`.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) =>
      new BadRequestException({
        statusCode: 400,
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Hay datos inválidos en la solicitud.',
        details: toFieldErrors(errors),
      }),
  });
}
