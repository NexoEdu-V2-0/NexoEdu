import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleMailAdapter } from './console-mail.adapter';

const message = {
  to: 'rectora@colegio.edu.co',
  template: 'ADMIN_INVITATION' as const,
  data: { schoolName: 'IED Prueba', activationUrl: 'http://localhost:3000/activate/abc' },
};

const delivery = { message, rendered: { subject: 's', html: 'h', text: 't' } };

describe('ConsoleMailAdapter', () => {
  afterEach(() => vi.restoreAllMocks());

  it('en desarrollo imprime destinatario, plantilla y enlace', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    await new ConsoleMailAdapter(false).deliver(delivery);
    const line = String(log.mock.calls[0]?.[0]);
    expect(line).toContain('rectora@colegio.edu.co');
    expect(line).toContain('ADMIN_INVITATION');
    expect(line).toContain('/activate/abc');
  });

  it('en producción solo escribe el nombre de la plantilla', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    await new ConsoleMailAdapter(true).deliver(delivery);
    const line = String(log.mock.calls[0]?.[0]);
    expect(line).toContain('ADMIN_INVITATION');
    // Ni destinatario, ni nombres, ni el enlace con su token.
    expect(line).not.toContain('@');
    expect(line).not.toContain('IED Prueba');
    expect(line).not.toContain('/activate/abc');
  });
});
