import { Logger } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** Cabecera donde el proxy de confianza manda la clave compartida. */
export const PROXY_SECRET_HEADER = 'x-nexoedu-proxy-secret';

// Comparamos los hash y no los textos: timingSafeEqual exige el mismo largo, y
// así el tiempo de respuesta tampoco da pistas de la clave.
const sha256 = (value: string): Buffer => createHash('sha256').update(value).digest();

/**
 * En las pruebas la web está en Vercel y la API en Render, con varios
 * intermediarios en medio, así que `request.ip` queda con la IP de uno de ellos.
 * Vercel pisa `x-forwarded-for` con la IP del usuario y los intermediarios de
 * Render van agregando las suyas detrás, así que la del usuario es la primera.
 * Ojo: `x-real-ip` no sirve, porque no llega a la API. Como a la API también se
 * puede llamar directo (y ahí la primera la escribe quien llama), solo le
 * creemos si la petición trae la clave que comparten Vercel y la API.
 *
 * @param secret valor de PROXY_SHARED_SECRET.
 * @returns middleware que deja en `request.ip` la IP del usuario. Si la clave no
 * coincide o la IP no es válida, no cambia nada.
 */
export function proxyClientIp(secret: string): RequestHandler {
  const expected = sha256(secret);
  const logger = new Logger('ProxyClientIp');
  // Basta con avisar una vez: si no, cualquiera podría llenar los logs.
  let warned = false;

  return (request: Request, _response: Response, next: NextFunction): void => {
    const received = request.get(PROXY_SECRET_HEADER);
    // La clave no debe seguir viajando dentro de la API (logs, errores…).
    delete request.headers[PROXY_SECRET_HEADER];

    const trusted = received !== undefined && timingSafeEqual(sha256(received), expected);
    if (received !== undefined && !trusted && !warned) {
      warned = true;
      logger.warn('Llegó una clave de proxy que no coincide con PROXY_SHARED_SECRET.');
    }

    const clientIp = request.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
    if (trusted && isIP(clientIp)) {
      // `ip` es un getter de Express: lo tapamos para que la auditoría y el
      // límite de peticiones usen la misma IP sin cambiar su código.
      Object.defineProperty(request, 'ip', { value: clientIp, configurable: true });
    }
    next();
  };
}
