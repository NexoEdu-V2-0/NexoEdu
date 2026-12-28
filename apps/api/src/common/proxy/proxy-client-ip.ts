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
 * Vercel manda la del usuario en `x-real-ip`, pero a la API también se puede
 * llamar directo y cualquiera podría inventar esa cabecera. Por eso solo le
 * creemos si la petición trae la clave que comparten Vercel y la API.
 *
 * @param secret valor de PROXY_SHARED_SECRET.
 * @returns middleware que deja en `request.ip` la IP del usuario. Si la clave no
 * coincide o la IP no es válida, no cambia nada.
 */
export function proxyClientIp(secret: string): RequestHandler {
  const expected = sha256(secret);

  return (request: Request, _response: Response, next: NextFunction): void => {
    const received = request.get(PROXY_SECRET_HEADER);
    // La clave no debe seguir viajando dentro de la API (logs, errores…).
    delete request.headers[PROXY_SECRET_HEADER];

    const clientIp = request.get('x-real-ip') ?? '';
    if (received && timingSafeEqual(sha256(received), expected) && isIP(clientIp)) {
      // `ip` es un getter de Express: lo tapamos para que la auditoría y el
      // límite de peticiones usen la misma IP sin cambiar su código.
      Object.defineProperty(request, 'ip', { value: clientIp, configurable: true });
    }
    next();
  };
}
