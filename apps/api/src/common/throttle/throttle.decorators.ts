import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { loadThrottleConfig } from '../../config/env';

/** Un minuto en milisegundos: todos los límites de HU-12 son "por minuto". */
export const ONE_MINUTE_MS = 60_000;

/**
 * Clave para contar los intentos de login: IP + correo (contratos.md §6.2).
 *
 * Contamos también por correo porque en un colegio muchos estudiantes salen a
 * internet por la misma IP; si solo contáramos la IP, uno que se equivoque 5
 * veces bloquearía a todo el salón. El límite global de 100/min por IP sigue
 * aplicando aparte, así que cambiar de correo no sirve para probar sin fin.
 *
 * @param request petición HTTP (el body ya viene parseado).
 * @returns la clave con la que el throttler cuenta los intentos.
 */
export function loginTracker(request: Request): string {
  const body: unknown = request.body;
  const email =
    typeof body === 'object' && body !== null && 'email' in body
      ? String((body as { email: unknown }).email)
          .trim()
          .toLowerCase()
      : '';
  return `${request.ip ?? ''}:${email}`;
}

/**
 * Límite del login: `THROTTLE_LOGIN_PER_MINUTE` intentos por minuto (5 por
 * defecto) para la misma IP y correo. Al pasarse responde 429.
 *
 * El límite se lee en cada petición (es barato) para no exigir variables de
 * entorno al momento de declarar el controlador.
 */
export const LoginThrottle = (): MethodDecorator & ClassDecorator =>
  Throttle({
    default: {
      limit: () => loadThrottleConfig().loginPerMinute,
      ttl: ONE_MINUTE_MS,
      getTracker: (request) => loginTracker(request as Request),
    },
  });

/**
 * Límite para endpoints sensibles: recuperar contraseña, activar cuenta,
 * inscribirse, importar y exportar (S2 y S3). Usa
 * `THROTTLE_SENSITIVE_PER_MINUTE` peticiones por minuto por IP (10 por defecto).
 */
export const SensitiveThrottle = (): MethodDecorator & ClassDecorator =>
  Throttle({
    default: {
      limit: () => loadThrottleConfig().sensitivePerMinute,
      ttl: ONE_MINUTE_MS,
    },
  });
