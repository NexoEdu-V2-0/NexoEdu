import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { PROXY_SECRET_HEADER, proxyClientIp } from './proxy-client-ip';

const SECRET = 'clave-ficticia-solo-para-pruebas-0001';
// Direcciones reservadas para documentación: no son de nadie.
const PROXY_IP = '198.51.100.1';
const USER_IP = '203.0.113.7';

/** Pasa una petición simulada por el middleware y la devuelve como quedó. */
function run(headers: Record<string, string>) {
  const request = {
    ip: PROXY_IP,
    headers: { ...headers },
    get(name: string) {
      return this.headers[name];
    },
  };
  const next = vi.fn();

  proxyClientIp(SECRET)(request as unknown as Request, {} as Response, next);

  expect(next).toHaveBeenCalledOnce();
  return request;
}

describe('proxyClientIp', () => {
  it('usa x-real-ip cuando la clave coincide y no deja la clave en la petición', () => {
    const request = run({ [PROXY_SECRET_HEADER]: SECRET, 'x-real-ip': USER_IP });

    expect(request.ip).toBe(USER_IP);
    expect(request.headers).not.toHaveProperty(PROXY_SECRET_HEADER);
  });

  it.each([
    ['sin clave', {}],
    ['con una clave equivocada', { [PROXY_SECRET_HEADER]: 'otra-clave' }],
    // Lo que manda Vercel si allá no existe la variable.
    [
      'con el nombre de la variable sin reemplazar',
      { [PROXY_SECRET_HEADER]: '$PROXY_SHARED_SECRET' },
    ],
  ])('ignora x-real-ip %s', (_case, secretHeader) => {
    const request = run({ ...secretHeader, 'x-real-ip': USER_IP });

    expect(request.ip).toBe(PROXY_IP);
  });

  it('ignora un x-real-ip que no es una IP', () => {
    const request = run({ [PROXY_SECRET_HEADER]: SECRET, 'x-real-ip': 'no-es-una-ip' });

    expect(request.ip).toBe(PROXY_IP);
  });
});
