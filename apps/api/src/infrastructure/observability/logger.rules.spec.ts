import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import {
  logContextFields,
  REDACT_PATHS,
  serializeRequest,
  serializeResponse,
} from './logger.rules';

describe('logContextFields', () => {
  const context = { correlationId: 'c-1', ip: '127.0.0.1' };
  const user = { id: 'u-1', role: 'STUDENT' as const, tenantId: 't-user', sessionId: 's-1' };

  it('no agrega nada fuera de una petición', () => {
    expect(logContextFields(undefined)).toEqual({});
  });

  it('sin sesión solo lleva el correlationId', () => {
    expect(logContextFields(context)).toStrictEqual({ correlationId: 'c-1' });
  });

  it('con sesión toma el colegio del usuario', () => {
    expect(logContextFields({ ...context, user })).toStrictEqual({
      correlationId: 'c-1',
      tenantId: 't-user',
      userId: 'u-1',
    });
  });

  it('prefiere el colegio ya resuelto (por ejemplo, el acceso contextual)', () => {
    const tenant = {
      id: 't-ctx',
      schemaName: 'tenant_000000000000',
      accessMode: 'NORMAL' as const,
    };
    expect(logContextFields({ ...context, user, tenant }).tenantId).toBe('t-ctx');
  });
});

describe('serializadores', () => {
  it('quita la búsqueda de la ruta y no copia cabeceras', () => {
    const request = {
      method: 'GET',
      url: '/students?search=1234567890&page=2',
      headers: { authorization: 'Bearer secreto' },
    };
    expect(serializeRequest(request)).toStrictEqual({ method: 'GET', url: '/students' });
  });

  it.each([
    '/auth/activation/abc123',
    '/auth/activation/abc123?utm=correo',
    '/auth/activation/abc123/',
    '/auth/activation/abc123/otra',
    '/auth/activation//abc123',
  ])('tapa el token de activación en %s', (url) => {
    expect(serializeRequest({ method: 'GET', url }).url).toBe('/auth/activation/[REDACTED]');
  });

  it('tapa el token aunque la ruta venga en mayúsculas', () => {
    const request = { method: 'GET', url: '/Auth/Activation/abc123' };
    expect(serializeRequest(request).url).toBe('/Auth/Activation/[REDACTED]');
  });

  it.each(['/auth/activate', '/auth/activation/', '/students/abc123'])(
    'deja igual la ruta %s',
    (url) => {
      expect(serializeRequest({ method: 'GET', url }).url).toBe(url);
    },
  );

  it('de la respuesta solo deja el código', () => {
    const response = { statusCode: 200, headers: { 'set-cookie': ['nx_refresh=abc'] } };
    expect(serializeResponse(response)).toStrictEqual({ statusCode: 200 });
  });
});

describe('REDACT_PATHS', () => {
  it('oculta contraseñas, datos personales y cookies', () => {
    let output = '';
    const logger = pino(
      { redact: { paths: REDACT_PATHS, censor: '[REDACTED]' } },
      { write: (line: string) => (output += line) },
    );

    logger.info({
      req: { headers: { authorization: 'Bearer secreto', cookie: 'nx_refresh=secreto' } },
      res: { headers: { 'set-cookie': ['nx_refresh=secreto'] } },
      password: 'secreto',
      body: { email: 'secreto@example.test' },
      data: { student: { documentNumber: 'secreto', guardianFullName: 'secreto' } },
    });

    const entry = JSON.parse(output) as Record<string, unknown>;
    expect(output).not.toContain('secreto');
    expect(entry).toMatchObject({
      req: { headers: { authorization: '[REDACTED]', cookie: '[REDACTED]' } },
      res: { headers: { 'set-cookie': '[REDACTED]' } },
      password: '[REDACTED]',
      body: { email: '[REDACTED]' },
      data: { student: { documentNumber: '[REDACTED]', guardianFullName: '[REDACTED]' } },
    });
  });
});
