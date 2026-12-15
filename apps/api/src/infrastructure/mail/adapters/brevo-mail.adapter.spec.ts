import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrevoMailAdapter } from './brevo-mail.adapter';

const delivery = {
  message: {
    to: 'rectora@colegio.edu.co',
    template: 'ADMIN_INVITATION' as const,
    data: { schoolName: 'IED Prueba' },
  },
  rendered: { subject: 'Asunto', html: '<p>hola</p>', text: 'hola' },
};
const adapter = new BrevoMailAdapter('secret-key', {
  name: 'NexoEdu',
  email: 'no-reply@nexoedu.co',
});

describe('BrevoMailAdapter', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('envía con la URL, cabeceras y cuerpo de Brevo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await adapter.deliver(delivery);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      'api-key': 'secret-key',
      'content-type': 'application/json',
      accept: 'application/json',
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(init.body))).toEqual({
      sender: { name: 'NexoEdu', email: 'no-reply@nexoedu.co' },
      to: [{ email: 'rectora@colegio.edu.co' }],
      subject: 'Asunto',
      htmlContent: '<p>hola</p>',
      textContent: 'hola',
    });
  });

  it('falla con el estado y sin filtrar el cuerpo ni la clave', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('rectora@colegio.edu.co secret-key', { status: 500 })),
    );

    const error = await adapter.deliver(delivery).then(
      () => new Error('no falló'),
      (e: unknown) => e as Error,
    );

    expect(error.message).toBe('Brevo respondió con estado 500');
    expect(error.message).not.toContain('rectora');
    expect(error.message).not.toContain('secret-key');
  });

  it('falla si la petición se aborta por tiempo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new DOMException('The operation timed out.', 'TimeoutError')),
    );

    await expect(adapter.deliver(delivery)).rejects.toThrow(/timed out/);
  });
});
