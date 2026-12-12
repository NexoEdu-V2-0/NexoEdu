import { describe, expect, it } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { RequestContext } from './request-context';
import { RequestContextMiddleware } from './request-context.middleware';

function invokeMiddleware(header: string | undefined, ip: string): Promise<string> {
  const middleware = new RequestContextMiddleware();
  let responseId = '';

  return new Promise((resolve, reject) => {
    const request = {
      get: () => header,
      ip,
    } as unknown as Request;
    const response = {
      setHeader: (_name: string, value: string) => {
        responseId = value;
      },
    } as unknown as Response;
    const next: NextFunction = () => {
      setTimeout(() => {
        try {
          const context = RequestContext.get();
          expect(context.ip).toBe(ip);
          expect(context.correlationId).toBe(responseId);
          resolve(context.correlationId);
        } catch (error) {
          reject(error);
        }
      }, 0);
    };

    middleware.use(request, response, next);
  });
}

describe('RequestContextMiddleware', () => {
  it('mantiene aislado el contexto de peticiones simultáneas', async () => {
    const [firstId, secondId] = await Promise.all([
      invokeMiddleware('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '192.0.2.1'),
      invokeMiddleware('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '192.0.2.2'),
    ]);

    expect(firstId).not.toBe(secondId);
  });

  it('genera y devuelve un UUID nuevo si la cabecera no es válida', async () => {
    const correlationId = await invokeMiddleware('no-es-un-uuid', '192.0.2.3');

    expect(correlationId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
