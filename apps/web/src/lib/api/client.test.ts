import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setSupportAccess } from '@/lib/support/support-store';
import {
  ApiError,
  apiDownload,
  apiFetch,
  fileNameFromDisposition,
  setConsentRequiredListener,
  setSessionRenewedListener,
} from './client';
import { clear, getAccessToken, setAccessToken } from './token-store';

// Fetch de mentira: cada prueba decide qué responde la "API" según la ruta.
type FakeHandler = (url: string, init: RequestInit) => Response | Promise<Response>;

function mockFetch(handler: FakeHandler) {
  const fetchMock = vi.fn<(input: RequestInfo | URL, init: RequestInit) => Promise<Response>>(
    (input, init) => Promise.resolve(handler(String(input), init)),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function authHeader(init: RequestInit): string | null {
  return new Headers(init.headers).get('Authorization');
}

function unauthorized(): Response {
  return Response.json(
    {
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Tu sesión expiró.',
      correlationId: 'c-401',
    },
    { status: 401 },
  );
}

describe('apiFetch', () => {
  let assignMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    clear();
    // jsdom no navega de verdad; espiamos assign para saber si mandamos al login.
    assignMock = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign: assignMock });
  });

  afterEach(() => {
    setSessionRenewedListener(null);
    setConsentRequiredListener(null);
    vi.unstubAllGlobals();
  });

  it('avisa al listener cuando la API responde 403 CONSENT_REQUIRED', async () => {
    const listener = vi.fn();
    setConsentRequiredListener(listener);
    mockFetch(() =>
      Response.json(
        {
          statusCode: 403,
          code: 'CONSENT_REQUIRED',
          message: 'Primero acepta la política de datos.',
          correlationId: 'c-403',
        },
        { status: 403 },
      ),
    );

    const error = await apiFetch('/me/student').catch((caught: unknown) => caught);

    expect(error).toMatchObject({ status: 403, code: 'CONSENT_REQUIRED' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('no avisa del consentimiento ante otros 403', async () => {
    const listener = vi.fn();
    setConsentRequiredListener(listener);
    mockFetch(() =>
      Response.json(
        { statusCode: 403, code: 'FORBIDDEN', message: 'No tienes permiso.', correlationId: 'c' },
        { status: 403 },
      ),
    );

    await apiFetch('/tenants').catch(() => undefined);

    expect(listener).not.toHaveBeenCalled();
  });

  it('antepone /api, agrega el bearer y manda la cookie del mismo origen', async () => {
    setAccessToken('token-a');
    const fetchMock = mockFetch(() => Response.json({ ok: true }));

    const result = await apiFetch<{ ok: boolean }>('/catalogs');

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/catalogs');
    expect(authHeader(init)).toBe('Bearer token-a');
    expect(init.credentials).toBe('same-origin');
  });

  it('serializa json como cuerpo con su Content-Type', async () => {
    const fetchMock = mockFetch(() => new Response(null, { status: 204 }));

    const result = await apiFetch('/tenants', { method: 'POST', json: { name: 'Demo' } });

    expect(result).toBeUndefined();
    const [, init] = fetchMock.mock.calls[0];
    expect(init.body).toBe('{"name":"Demo"}');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
  });

  it('ante un 401 renueva la sesión y repite la petición con el token nuevo', async () => {
    setAccessToken('token-viejo');
    const fetchMock = mockFetch((url, init) => {
      if (url === '/api/auth/refresh') return Response.json({ accessToken: 'token-nuevo' });
      return authHeader(init) === 'Bearer token-nuevo' ? Response.json({ id: 1 }) : unauthorized();
    });

    const result = await apiFetch<{ id: number }>('/me');

    expect(result).toEqual({ id: 1 });
    expect(getAccessToken()).toBe('token-nuevo');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/me',
      '/api/auth/refresh',
      '/api/me',
    ]);
  });

  it('avisa al listener cuando renueva la sesión por un 401', async () => {
    setAccessToken('token-viejo');
    const refreshBody = { accessToken: 'token-nuevo', expiresIn: 900 };
    mockFetch((url, init) => {
      if (url === '/api/auth/refresh') return Response.json(refreshBody);
      return authHeader(init) === 'Bearer token-nuevo' ? Response.json({ id: 1 }) : unauthorized();
    });
    const listener = vi.fn();
    setSessionRenewedListener(listener);

    await apiFetch('/me');

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(refreshBody);
  });

  it('hace un solo refresh aunque fallen tres peticiones a la vez', async () => {
    setAccessToken('token-viejo');
    let resolveRefresh: (response: Response) => void = () => {};
    const fetchMock = mockFetch((url, init) => {
      if (url === '/api/auth/refresh') {
        // Dejamos el refresh colgado hasta que las tres peticiones hayan fallado.
        return new Promise<Response>((resolve) => {
          resolveRefresh = resolve;
        });
      }
      return authHeader(init) === 'Bearer token-nuevo' ? Response.json({ url }) : unauthorized();
    });

    const calls = Promise.all([apiFetch('/a'), apiFetch('/b'), apiFetch('/c')]);
    await vi.waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => url === '/api/auth/refresh')).toBe(true);
    });
    resolveRefresh(Response.json({ accessToken: 'token-nuevo' }));
    await calls;

    const refreshCalls = fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh');
    expect(refreshCalls).toHaveLength(1);
  });

  it('si el refresh falla, borra el token y manda al login', async () => {
    setAccessToken('token-viejo');
    mockFetch(() => unauthorized());

    await expect(apiFetch('/me')).rejects.toBeInstanceOf(ApiError);

    expect(getAccessToken()).toBeNull();
    expect(assignMock).toHaveBeenCalledWith('/login');
  });

  it('no intenta renovar cuando el 401 viene de una ruta de /auth', async () => {
    const fetchMock = mockFetch(() => unauthorized());

    await expect(apiFetch('/auth/login', { method: 'POST', json: {} })).rejects.toMatchObject({
      status: 401,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(assignMock).not.toHaveBeenCalled();
  });

  it('convierte el cuerpo de error de la API en ApiError', async () => {
    mockFetch(() =>
      Response.json(
        {
          statusCode: 409,
          code: 'CONFLICT',
          message: 'Ya existe un colegio con ese código DANE.',
          correlationId: 'c-409',
          details: [{ field: 'daneCode', message: 'Repetido' }],
        },
        { status: 409 },
      ),
    );

    const error = await apiFetch('/tenants').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'Ya existe un colegio con ese código DANE.',
      correlationId: 'c-409',
      details: [{ field: 'daneCode', message: 'Repetido' }],
    });
  });

  it('arma un ApiError genérico si la respuesta no trae el cuerpo estándar', async () => {
    mockFetch(() => new Response('<html>Bad Gateway</html>', { status: 502 }));

    const error = await apiFetch('/health').catch((caught: unknown) => caught);

    expect(error).toMatchObject({ status: 502, code: 'INTERNAL_ERROR' });
  });
});

describe('apiDownload', () => {
  beforeEach(() => {
    setAccessToken('token-vigente');
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:1'),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('pide el archivo con el token y lo descarga con el nombre que manda la API', async () => {
    const fetchMock = mockFetch(
      () =>
        new Response('fila,columna', {
          headers: { 'Content-Disposition': 'attachment; filename="errores-lote.xlsx"' },
        }),
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    let downloadName = '';
    click.mockImplementation(function (this: HTMLAnchorElement) {
      downloadName = this.download;
    });

    await apiDownload('/imports/1/errors.xlsx', 'errores.xlsx');

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe('/api/imports/1/errors.xlsx');
    expect(authHeader(init as RequestInit)).toBe('Bearer token-vigente');
    expect(click).toHaveBeenCalledOnce();
    expect(downloadName).toBe('errores-lote.xlsx');
  });

  it('lanza ApiError y no descarga nada si la API responde con error', async () => {
    mockFetch(() =>
      Response.json(
        { statusCode: 404, code: 'NOT_FOUND', message: 'No existe.', correlationId: 'c' },
        { status: 404 },
      ),
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await expect(apiDownload('/imports/x/errors.xlsx')).rejects.toBeInstanceOf(ApiError);
    expect(click).not.toHaveBeenCalled();
  });
});

describe('fileNameFromDisposition', () => {
  it('lee la forma simple y la codificada', () => {
    expect(fileNameFromDisposition('attachment; filename="plantilla.xlsx"')).toBe('plantilla.xlsx');
    expect(fileNameFromDisposition("attachment; filename*=UTF-8''a%C3%B1o.xlsx")).toBe('año.xlsx');
  });

  it('devuelve null si no hay nombre', () => {
    expect(fileNameFromDisposition(null)).toBeNull();
    expect(fileNameFromDisposition('attachment')).toBeNull();
  });

  it('en modo soporte manda el colegio solo en las consultas', async () => {
    setSupportAccess({ tenantId: 't1', tenantName: 'Colegio', expiresAt: '' });
    const fetchMock = mockFetch(() => Response.json({}));
    await apiFetch('/students');
    await apiFetch('/tenants/t1/contextual-access', { method: 'POST', json: {} });
    setSupportAccess(null);
    await apiFetch('/students');
    const sent = fetchMock.mock.calls.map(([, init]) =>
      new Headers(init.headers).get('x-tenant-id'),
    );
    expect(sent).toEqual(['t1', null, null]);
  });
});
