import { afterEach, describe, expect, it, vi } from 'vitest';
import { getHealth } from './health';

describe('getHealth', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('consulta la ruta pública a través del proxy y devuelve el estado', async () => {
    const body = { status: 'ok', db: 'up' };
    const send = vi.fn().mockResolvedValue(Response.json(body));
    vi.stubGlobal('fetch', send);
    expect(await getHealth()).toEqual(body);
    expect(send).toHaveBeenCalledWith('/api/health', expect.anything());
  });

  it('no da por disponible una base sin comprobar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ status: 'ok' })));
    expect(await getHealth()).toEqual({ status: 'respuesta inválida', db: 'desconocido' });
  });

  it('muestra el código cuando la API responde con error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    expect(await getHealth()).toEqual({ status: 'error HTTP 503', db: 'desconocido' });
  });

  it('no rompe la página si la API no responde', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    expect(await getHealth()).toEqual({ status: 'no responde', db: 'desconocido' });
  });
});
