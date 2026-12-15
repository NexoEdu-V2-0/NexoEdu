import { describe, expect, it, vi } from 'vitest';
import type { MailService } from '../../infrastructure/mail/mail.service';
import type { AuditService } from '../audit/audit.service';
import type { OneTimeTokenService } from '../auth/one-time-token.service';
import { TenantAdminsService } from './tenant-admins.service';
import type { AdminRelation, TenantsRepository } from './tenants.repository';

vi.mock('../../config/env', () => ({ loadMailConfig: () => ({ webBaseUrl: 'http://web.test' }) }));

const tenant = { id: 't-1', name: 'IED Prueba', status: 'ACTIVE' as const };
const pendingAdmin: AdminRelation = {
  id: 'u-1',
  email: 'admin@example.test',
  status: 'PENDING_ACTIVATION',
  hasPassword: false,
  hasActiveHere: true,
  hasActiveElsewhere: false,
};
const activeAdmin: AdminRelation = { ...pendingAdmin, status: 'ACTIVE', hasPassword: true };
const disabledAdmin: AdminRelation = { ...activeAdmin, status: 'DISABLED', hasActiveHere: false };

function setup() {
  const repository = {
    findSummary: vi.fn().mockResolvedValue(tenant),
    emailExists: vi.fn().mockResolvedValue(false),
    createAdmin: vi
      .fn()
      .mockResolvedValue({ id: 'u-1', email: 'admin@example.test', status: 'PENDING_ACTIVATION' }),
    findAdminRelation: vi.fn().mockResolvedValue(activeAdmin),
    deactivateAdmin: vi.fn().mockResolvedValue(undefined),
    reactivateAdmin: vi.fn().mockResolvedValue(undefined),
  };
  const tokens = {
    issue: vi.fn().mockResolvedValue('t'.repeat(43)),
    revokeAll: vi.fn().mockResolvedValue(undefined),
  };
  const mail = { send: vi.fn().mockResolvedValue(undefined) };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const service = new TenantAdminsService(
    repository as unknown as TenantsRepository,
    tokens as unknown as OneTimeTokenService,
    mail as unknown as MailService,
    audit as unknown as AuditService,
  );
  return { service, repository, tokens, mail, audit };
}

describe('TenantAdminsService.create', () => {
  const input = { email: 'admin@example.test' };

  it('crea la cuenta, manda la invitación y audita', async () => {
    const { service, repository, mail, audit } = setup();
    const admin = await service.create('t-1', input);

    expect(repository.createAdmin).toHaveBeenCalledWith('t-1', 'admin@example.test');
    expect(mail.send).toHaveBeenCalledWith({
      to: 'admin@example.test',
      template: 'ADMIN_INVITATION',
      data: {
        schoolName: 'IED Prueba',
        activationUrl: `http://web.test/activate/${'t'.repeat(43)}`,
      },
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ADMIN_INVITED', entityId: 'u-1', tenantId: 't-1' }),
    );
    expect(admin).toEqual({ id: 'u-1', email: 'admin@example.test', status: 'PENDING_ACTIVATION' });
  });

  it('colegio inexistente → 404', async () => {
    const { service, repository } = setup();
    repository.findSummary.mockResolvedValue(null);
    await expect(service.create('t-1', input)).rejects.toMatchObject({ status: 404 });
  });

  it('colegio que no está ACTIVE → 409 sin crear nada', async () => {
    const { service, repository } = setup();
    repository.findSummary.mockResolvedValue({ ...tenant, status: 'PROVISIONING' });
    await expect(service.create('t-1', input)).rejects.toMatchObject({ status: 409 });
    expect(repository.createAdmin).not.toHaveBeenCalled();
  });

  it('correo con cuenta → 409 sin crear nada', async () => {
    const { service, repository } = setup();
    repository.emailExists.mockResolvedValue(true);
    await expect(service.create('t-1', input)).rejects.toMatchObject({ status: 409 });
    expect(repository.createAdmin).not.toHaveBeenCalled();
  });

  it('si el correo falla cierra el enlace, no audita y aun así devuelve la cuenta', async () => {
    const { service, mail, tokens, audit } = setup();
    mail.send.mockRejectedValue(new Error('smtp caído'));
    await expect(service.create('t-1', input)).resolves.toMatchObject({ id: 'u-1' });
    expect(tokens.revokeAll).toHaveBeenCalledWith('u-1', 'ACTIVATION');
    expect(audit.log).not.toHaveBeenCalled();
  });
});

describe('TenantAdminsService.updateStatus', () => {
  it('colegio o usuario inexistentes → 404', async () => {
    const { service, repository } = setup();
    repository.findAdminRelation.mockResolvedValue(null);
    await expect(service.updateStatus('t-1', 'u-1', { status: 'DISABLED' })).rejects.toMatchObject({
      status: 404,
    });
    repository.findSummary.mockResolvedValue(null);
    await expect(service.updateStatus('t-1', 'u-1', { status: 'DISABLED' })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('desactiva al admin activo y audita', async () => {
    const { service, repository, audit } = setup();
    const result = await service.updateStatus('t-1', 'u-1', { status: 'DISABLED' });
    expect(repository.deactivateAdmin).toHaveBeenCalledWith('t-1', 'u-1');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ADMIN_DEACTIVATED', entityId: 'u-1', tenantId: 't-1' }),
    );
    expect(result).toMatchObject({ id: 'u-1', status: 'DISABLED' });
  });

  it('desactivar a uno ya desactivado no cambia nada', async () => {
    const { service, repository, audit } = setup();
    repository.findAdminRelation.mockResolvedValue(disabledAdmin);
    const result = await service.updateStatus('t-1', 'u-1', { status: 'DISABLED' });
    expect(repository.deactivateAdmin).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
    expect(result.status).toBe('DISABLED');
  });

  it('reactiva con contraseña → ACTIVE y audita', async () => {
    const { service, repository, audit } = setup();
    repository.findAdminRelation.mockResolvedValue(disabledAdmin);
    const result = await service.updateStatus('t-1', 'u-1', { status: 'ACTIVE' });
    expect(repository.reactivateAdmin).toHaveBeenCalledWith('t-1', 'u-1', 'ACTIVE');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ADMIN_REACTIVATED' }),
    );
    expect(result.status).toBe('ACTIVE');
  });

  it('reactiva sin contraseña → PENDING_ACTIVATION', async () => {
    const { service, repository } = setup();
    repository.findAdminRelation.mockResolvedValue({
      ...disabledAdmin,
      hasPassword: false,
      status: 'DISABLED',
    });
    const result = await service.updateStatus('t-1', 'u-1', { status: 'ACTIVE' });
    expect(repository.reactivateAdmin).toHaveBeenCalledWith('t-1', 'u-1', 'PENDING_ACTIVATION');
    expect(result.status).toBe('PENDING_ACTIVATION');
  });

  it('reactivar a uno que ya está activo no cambia nada', async () => {
    const { service, repository } = setup();
    await service.updateStatus('t-1', 'u-1', { status: 'ACTIVE' });
    expect(repository.reactivateAdmin).not.toHaveBeenCalled();
  });

  it('reactivar a quien administra otro colegio → 409', async () => {
    const { service, repository } = setup();
    repository.findAdminRelation.mockResolvedValue({ ...disabledAdmin, hasActiveElsewhere: true });
    await expect(service.updateStatus('t-1', 'u-1', { status: 'ACTIVE' })).rejects.toMatchObject({
      status: 409,
    });
    expect(repository.reactivateAdmin).not.toHaveBeenCalled();
  });
});

describe('TenantAdminsService.resendInvitation', () => {
  it('manda un enlace nuevo y audita', async () => {
    const { service, repository, tokens, mail, audit } = setup();
    repository.findAdminRelation.mockResolvedValue(pendingAdmin);
    await service.resendInvitation('t-1', 'u-1');
    expect(tokens.issue).toHaveBeenCalledWith('u-1', 'ACTIVATION', expect.any(Number));
    expect(mail.send).toHaveBeenCalledWith(
      expect.objectContaining({ template: 'ADMIN_INVITATION' }),
    );
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'ADMIN_INVITED' }));
  });

  it('404 si el colegio no existe, el usuario no es admin o ya no está activo aquí', async () => {
    const { service, repository } = setup();
    repository.findAdminRelation.mockResolvedValue(null);
    await expect(service.resendInvitation('t-1', 'u-1')).rejects.toMatchObject({ status: 404 });
    repository.findAdminRelation.mockResolvedValue({ ...pendingAdmin, hasActiveHere: false });
    await expect(service.resendInvitation('t-1', 'u-1')).rejects.toMatchObject({ status: 404 });
    repository.findSummary.mockResolvedValue(null);
    await expect(service.resendInvitation('t-1', 'u-1')).rejects.toMatchObject({ status: 404 });
  });

  it('colegio no ACTIVE → 409', async () => {
    const { service, repository } = setup();
    repository.findAdminRelation.mockResolvedValue(pendingAdmin);
    repository.findSummary.mockResolvedValue({ ...tenant, status: 'INACTIVE' });
    await expect(service.resendInvitation('t-1', 'u-1')).rejects.toMatchObject({ status: 409 });
  });

  it('cuenta ya activada → 410 y no manda correo', async () => {
    const { service, mail, tokens } = setup();
    await expect(service.resendInvitation('t-1', 'u-1')).rejects.toMatchObject({ status: 410 });
    expect(tokens.issue).not.toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('si el correo falla cierra el enlace y relanza el error', async () => {
    const { service, repository, mail, tokens, audit } = setup();
    repository.findAdminRelation.mockResolvedValue(pendingAdmin);
    mail.send.mockRejectedValue(new Error('smtp caído'));
    await expect(service.resendInvitation('t-1', 'u-1')).rejects.toThrow('smtp caído');
    expect(tokens.revokeAll).toHaveBeenCalledWith('u-1', 'ACTIVATION');
    expect(audit.log).not.toHaveBeenCalled();
  });
});
