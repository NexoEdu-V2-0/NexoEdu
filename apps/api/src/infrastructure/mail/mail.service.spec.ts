import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../core/audit/audit.service';
import type { QueueService } from '../queue/queue.service';
import { MailService } from './mail.service';

const message = {
  to: 'rectora@colegio.edu.co',
  template: 'ADMIN_INVITATION' as const,
  data: { schoolName: 'IED Prueba', activationUrl: 'http://localhost:3000/activate/abc' },
};

function build(deliver = vi.fn().mockResolvedValue(undefined)) {
  const queues = { isEnabled: () => false, connection: null } as unknown as QueueService;
  const service = new MailService(
    queues,
    { deliver },
    { log: vi.fn() } as unknown as AuditService,
    300,
    { recordSecurityEvent: vi.fn() },
  );
  service.onModuleInit();
  return { service, deliver };
}

describe('MailService sin Redis', () => {
  it('entrega directo, con la plantilla ya renderizada', async () => {
    const { service, deliver } = build();

    await service.send(message);

    expect(deliver).toHaveBeenCalledOnce();
    const delivery = deliver.mock.calls[0]?.[0] as { message: unknown; rendered: { html: string } };
    expect(delivery.message).toEqual(message);
    expect(delivery.rendered.html).toContain('IED Prueba');
  });

  it('deja pasar el error del proveedor', async () => {
    const { service } = build(vi.fn().mockRejectedValue(new Error('SMTP caído')));
    await expect(service.send(message)).rejects.toThrow('SMTP caído');
  });

  it('entrega el recordatorio directo y devuelve que no fue encolado', async () => {
    const { service, deliver } = build();
    await expect(
      service.sendReminder({ ...message, template: 'CAMPAIGN_REMINDER' }, 'reminder_prueba'),
    ).resolves.toBe(false);
    expect(deliver).toHaveBeenCalledOnce();
  });

  it('reporta 0 correos pendientes y 0 fallidos', async () => {
    const { service } = build();
    expect(await service.getPendingCount()).toBe(0);
    expect(await service.getFailedCount()).toBe(0);
  });

  it('sin Redis no hay cupo diario: getRemainingToday devuelve null', async () => {
    const { service } = build();
    expect(await service.getRemainingToday()).toBeNull();
  });

  it('corre prepare y avisa que salió, igual que el worker', async () => {
    const { service, deliver } = build();
    const onSent = vi.fn();
    service.registerTemplateHooks('ADMIN_INVITATION', {
      prepare: async () => ({ schoolName: 'IED Preparada' }),
    });
    service.registerTemplateHooks('ADMIN_INVITATION', { onSent });

    await service.send({ ...message, data: { userId: 'u1' } });

    const delivery = deliver.mock.calls[0]?.[0] as { message: { data: unknown } };
    expect(delivery.message.data).toEqual({ userId: 'u1', schoolName: 'IED Preparada' });
    expect(onSent).toHaveBeenCalledWith({ userId: 'u1' });
  });

  it('si el proveedor falla avisa el intento y el fallo definitivo', async () => {
    const { service } = build(vi.fn().mockRejectedValue(new Error('SMTP caído')));
    const hooks = { onAttemptFailed: vi.fn(), onFailed: vi.fn(), onSent: vi.fn() };
    service.registerTemplateHooks('ADMIN_INVITATION', hooks);

    await expect(service.send(message)).rejects.toThrow('SMTP caído');

    expect(hooks.onAttemptFailed).toHaveBeenCalledOnce();
    expect(hooks.onFailed).toHaveBeenCalledOnce();
    expect(hooks.onSent).not.toHaveBeenCalled();
  });

  it('sin Redis no conserva trabajos', async () => {
    const { service } = build();
    await expect(service.hasJob('invite-1')).resolves.toBe(false);
  });
});
