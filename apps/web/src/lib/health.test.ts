import { describe, expect, it } from 'vitest';
import { getHealth } from './health';

// Armamos un fetch de mentira para no depender de que la API esté arriba.
function fakeFetch(response: Response | Error): typeof fetch {
  return async () => {
    if (response instanceof Error) throw response;
    return response;
  };
}

describe('getHealth', () => {
  it('devuelve lo que responde la API cuando todo está bien', async () => {
    const body = { api: 'ok', database: 'ok' };
    const result = await getHealth(fakeFetch(Response.json(body)));
    expect(result).toEqual(body);
  });

  it('muestra el código cuando la API responde con error', async () => {
    const result = await getHealth(fakeFetch(new Response(null, { status: 503 })));
    expect(result).toEqual({ api: 'error HTTP 503', database: 'desconocido' });
  });

  it('no rompe la página si la API no responde', async () => {
    const result = await getHealth(fakeFetch(new TypeError('fetch failed')));
    expect(result).toEqual({ api: 'no responde', database: 'desconocido' });
  });
});
