import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleMailAdapter } from './console-mail.adapter';

const message = {
  to: 'rectora@colegio.edu.co',
  template: 'ADMIN_INVITATION' as const,
  data: { schoolName: 'IED Prueba', activationUrl: 'http://localhost:3000/activate/abc' },
};

describe('ConsoleMailAdapter', () => {
  afterEach(() => vi.restoreAllMocks());

  it('en desarrollo imprime destinatario, plantilla y enlace', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    await new ConsoleMailAdapter(false).send(message);
    const line = String(log.mock.calls[0]?.[0]);
    expect(line).toContain('rectora@colegio.edu.co');
    expect(line).toContain('ADMIN_INVITATION');
    expect(line).toContain('/activate/abc');
  });

  it('en producción no deja el correo completo en el log', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    await new ConsoleMailAdapter(true).send(message);
    const line = String(log.mock.calls[0]?.[0]);
    expect(line).not.toContain('rectora@colegio.edu.co');
    expect(line).toContain('r******@c******.edu.co');
  });
});
