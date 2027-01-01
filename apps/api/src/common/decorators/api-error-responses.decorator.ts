import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ApiErrorBodyDto } from '../filters/api-error-body.dto';

/**
 * Documenta en Swagger los errores de un endpoint, todos con el cuerpo `ApiErrorBody`.
 * Solo afecta la documentación; no cambia lo que responde la API.
 *
 * @param errors descripción en español de cada código HTTP que puede devolver.
 * @param options `auth` agrega el 401 de sesión (por defecto sí; ponlo en false en
 *   rutas `@Public()`). `throttle` agrega el 429 (por defecto no). Si `errors` ya
 *   trae ese código, gana tu descripción.
 * @returns el decorador para el método o el controlador.
 *
 * @example
 * ```ts
 * @ApiErrorResponses({ 404: 'El estudiante no existe en tu institución.' })
 * @Get(':id')
 * findOne() {}
 * ```
 */
export function ApiErrorResponses(
  errors: Record<number, string>,
  options: { auth?: boolean; throttle?: boolean } = {},
): MethodDecorator & ClassDecorator {
  const { auth = true, throttle = false } = options;
  const defaults: Record<number, string> = {};
  if (auth) defaults[401] = 'Falta el token de acceso o ya venció.';
  if (throttle) defaults[429] = 'Demasiadas peticiones; espera un momento.';
  // Lo de `errors` va después para que pise las descripciones por defecto.
  const all = { ...defaults, ...errors };

  return applyDecorators(
    ...Object.entries(all).map(([status, description]) =>
      ApiResponse({ status: Number(status), description, type: ApiErrorBodyDto }),
    ),
  );
}
