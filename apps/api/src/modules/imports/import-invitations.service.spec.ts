import { describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import type { AuditService } from '../../core/audit/audit.service';
import type { ActivationService } from '../../core/auth/activation.service';
import type { MailTemplateHooks } from '../../infrastructure/mail/mail-template.hooks';
import type { MailService } from '../../infrastructure/mail/mail.service';
import type { TenantSchemaService } from '../../tenant-platform/tenant-schema.service';
import type { StudentIdentityService } from '../students/student-identity.service';
import type { ImportInvitationsRepository } from './import-invitations.repository';
import { toInvitationCounts } from './import-invitations.rules';
import { ImportInvitationsService } from './import-invitations.service';

function setup() {
  const registered: MailTemplateHooks[] = [];
  const repository = {
    findRetryable: vi.fn().mockResolvedValue([]),
    claim: vi.fn().mockResolvedValue(true),
    close: vi.fn().mockResolvedValue(undefined),
  };
  const activation = { enqueueStudentInvitation: vi.fn().mockResolvedValue(undefined) };
  const mail = {
    hasJob: vi.fn().mockResolvedValue(false),
    registerTemplateHooks: vi.fn((_template: string, hooks: MailTemplateHooks) =>
      registered.push(hooks),
    ),
  };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const identities = {
    findEmailsByUserIds: vi
      .fn()
      .mockImplementation(async (ids: string[]) => new Map(ids.map((id) => [id, `${id}@x.test`]))),
  };
  const tenantSchemas = { findSchemaName: vi.fn().mockResolvedValue('tenant_0123456789ab') };
  const service = new ImportInvitationsService(
    repository as unknown as ImportInvitationsRepository,
    activation as unknown as ActivationService,
    mail as unknown as MailService,
    audit as unknown as AuditService,
    identities as unknown as StudentIdentityService,
    tenantSchemas as unknown as TenantSchemaService,
  );
  service.onModuleInit();
  return { service, repository, activation, mail, audit, hooks: registered[0] };
}

const inSchool = <T>(callback: () => Promise<T>) =>
  runWithRequestContext(
    {
      correlationId: 'c',
      ip: '',
      tenant: { id: 't1', schemaName: 'tenant_0123456789ab', accessMode: 'NORMAL' },
    },
    callback,
  );

const row = (userId: string, status: 'PENDING' | 'FAILED') => ({
  id: `row-${userId}`,
  userId,
  status,
  attempts: 1,
});

describe('ImportInvitationsService.retry', () => {
  it('reenvía las fallidas y las pendientes sin trabajo, no las que siguen en cola', async () => {
    const { service, repository, activation, mail } = setup();
    repository.findRetryable.mockResolvedValue([
      row('failed', 'FAILED'),
      row('lost', 'PENDING'),
      row('queued', 'PENDING'),
    ]);
    mail.hasJob.mockImplementation(async (jobId: string) => jobId === 'invite-b1-queued-1');

    await expect(inSchool(() => service.retry('b1'))).resolves.toBe(2);

    expect(activation.enqueueStudentInvitation.mock.calls.map(([job]) => job.jobId)).toEqual([
      'invite-b1-failed-2',
      'invite-b1-lost-2',
    ]);
  });

  it('no encola la que otra petición ya reclamó', async () => {
    const { service, repository, activation } = setup();
    repository.findRetryable.mockResolvedValue([row('a', 'FAILED')]);
    repository.claim.mockResolvedValue(false);
    await expect(inSchool(() => service.retry('b1'))).resolves.toBe(0);
    expect(activation.enqueueStudentInvitation).not.toHaveBeenCalled();
  });

  it('no toca un lote que todavía se está encolando', async () => {
    const { service, repository } = setup();
    await inSchool(() => service.whileSending('b1', () => service.retry('b1')));
    expect(repository.findRetryable).not.toHaveBeenCalled();
  });

  it('si no se puede encolar, deja la fila FAILED y audita sin propagar', async () => {
    const { service, repository, activation, audit } = setup();
    activation.enqueueStudentInvitation.mockRejectedValue(new Error('redis caído'));
    await inSchool(() => service.send('b1', [{ userId: 'a', email: 'a@x.test', attempts: 1 }]));
    expect(repository.close).toHaveBeenCalledWith('b1', 'a', 'FAILED');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'MAIL_FAILED' }));
  });
});

describe('Avisos del correo', () => {
  it('anota el resultado solo de las invitaciones de un lote', async () => {
    const { hooks, repository } = setup();
    await hooks.onSent?.({ tenantId: 't1', userId: 'a' });
    expect(repository.close).not.toHaveBeenCalled();
    await hooks.onSkipped?.({ tenantId: 't1', userId: 'a', batchId: 'b1' });
    expect(repository.close).toHaveBeenCalledWith('b1', 'a', 'SKIPPED');
  });
});

describe('toInvitationCounts', () => {
  it('no cuenta las SKIPPED en el total', () => {
    const lastSentAt = new Date('2026-12-22T10:00:00Z');
    const counts = toInvitationCounts([
      { batchId: 'b', status: 'SENT', count: 2, lastSentAt },
      { batchId: 'b', status: 'FAILED', count: 1, lastSentAt: null },
      { batchId: 'b', status: 'SKIPPED', count: 5, lastSentAt: null },
    ]);
    expect(counts.get('b')).toEqual({
      invitationsTotal: 3,
      invitationsSent: 2,
      invitationsPending: 0,
      invitationsFailed: 1,
      invitationsSentAt: lastSentAt.toISOString(),
    });
  });
});
