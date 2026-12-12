import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { runWithRequestContext } from './request-context';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Crea y propaga el contexto aislado para cada petición HTTP. */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  /** Conserva un correlationId válido o genera uno nuevo y guarda la IP. */
  use(request: Request, response: Response, next: NextFunction): void {
    const requestedId = request.get('x-correlation-id');
    const correlationId =
      requestedId && UUID_PATTERN.test(requestedId) ? requestedId : randomUUID();

    response.setHeader('x-correlation-id', correlationId);
    runWithRequestContext({ correlationId, ip: request.ip ?? '' }, next);
  }
}
