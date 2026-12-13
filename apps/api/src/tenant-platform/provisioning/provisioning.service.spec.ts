import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../core/audit/audit.service';
import type { OneTimeTokenService } from '../../core/auth/one-time-token.service';
import type { MailService } from '../../infrastructure/mail/mail.service';
import type { TenantMigrator } from '../migrations/tenant-migrator';
import type { ProvisioningRepository, TenantToProvision } from './provisioning.repository';
import { PROVISIONING_ERROR_MESSAGES } from './provisioning.rules';
import { ProvisioningService } from './provisioning.service';

const tenant: TenantToProvision = {
  id: 't-1',
  name: 'IED Prueba',
  schemaName: 'tenant_aaaaaaaaaaaa',
  status: 'PROVISIONING',
};
const admin = {
  id: 'u-1',
  email: 'rectoria@colegio.edu.co',
  status: 'PENDING_ACTIVATION' as const,
};

/** Servicio con todas sus dependencias simuladas y el camino feliz por defecto. */
function setup() {
  const repository = {
    findTenant: vi.fn().mockResolvedValue(tenant),
    findFirstAdmin: vi.fn().mockResolvedValue(admin),
    createSchema: vi.fn().mockResolvedValue(undefined),
    grantRuntimeAccess: vi.fn().mockResolvedValue(undefined),
    markActive: vi.fn().mockResolvedValue(undefined),
    markError: vi.fn().mockResolvedValue(undefined),
  };
  const migrator = {
    migrateSchema: vi.fn().mockResolvedValue({ result: 'APPLIED', error: null }),
  };
  const tokens = {
    hasValid: vi.fn().mockResolvedValue(false),
    issue: vi.fn().mockResolvedValue('token-en-claro'),
    revokeAll: vi.fn().mockResolvedValue(undefined),
  };
  const mail = { send: vi.fn().mockResolvedValue(undefined) };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const service = new ProvisioningService(
    repository as unknown as ProvisioningRepository,
    migrator as unknown as TenantMigrator,
    tokens as unknown as OneTimeTokenService,
    mail as unknown as MailService,
    audit as unknown as AuditService,
    'https://web.example',
  );
  return { service, repository, migrator, tokens, mail, audit };
}

describe('ProvisioningService', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('corre los pasos en orden e invita al admin con el enlace de activación', async () => {
    const { service, repository, migrator, mail, audit } = setup();
    await service.provision('t-1');

    expect(repository.createSchema).toHaveBeenCalledWith('tenant_aaaaaaaaaaaa');
    expect(migrator.migrateSchema).toHaveBeenCalledWith('tenant_aaaaaaaaaaaa');
    expect(repository.grantRuntimeAccess).toHaveBeenCalledWith('tenant_aaaaaaaaaaaa');
    expect(mail.send).toHaveBeenCalledWith({
      to: 'rectoria@colegio.edu.co',
      template: 'ADMIN_INVITATION',
      data: {
        schoolName: 'IED Prueba',
        activationUrl: 'https://web.example/activate/token-en-claro',
      },
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ADMIN_INVITED', entityId: 'u-1', tenantId: 't-1' }),
    );
    expect(repository.markActive).toHaveBeenCalledWith('t-1');
    expect(repository.markError).not.toHaveBeenCalled();
    // El orden importa: no se migra un schema que no existe ni se activa sin invitar.
    const order = [
      repository.createSchema.mock.invocationCallOrder[0],
      migrator.migrateSchema.mock.invocationCallOrder[0],
      repository.grantRuntimeAccess.mock.invocationCallOrder[0],
      mail.send.mock.invocationCallOrder[0],
      repository.markActive.mock.invocationCallOrder[0],
    ];
    expect([...order].sort((a = 0, b = 0) => a - b)).toEqual(order);
  });

  it('si falla dar los permisos al rol de la API, marca ERROR y no invita', async () => {
    const { service, repository, mail } = setup();
    repository.grantRuntimeAccess.mockRejectedValue(
      new Error('permission denied for schema tenant_aaaaaaaaaaaa'),
    );
    await service.provision('t-1');

    expect(repository.markError).toHaveBeenCalledWith(
      't-1',
      PROVISIONING_ERROR_MESSAGES.GRANT_RUNTIME_ACCESS,
    );
    expect(mail.send).not.toHaveBeenCalled();
    expect(repository.markActive).not.toHaveBeenCalled();
  });

  it('no hace nada si el colegio no existe o ya no está en PROVISIONING', async () => {
    const { service, repository } = setup();
    repository.findTenant.mockResolvedValueOnce(null);
    await service.provision('t-x');
    repository.findTenant.mockResolvedValueOnce({ ...tenant, status: 'ACTIVE' });
    await service.provision('t-1');
    expect(repository.createSchema).not.toHaveBeenCalled();
    expect(repository.markError).not.toHaveBeenCalled();
  });

  it('si la migración falla, marca ERROR con el mensaje fijo y no sigue', async () => {
    const { service, repository, migrator, mail } = setup();
    migrator.migrateSchema.mockResolvedValue({
      result: 'FAILED',
      error: 'relation "students" already exists at postgresql://u:clave@host/db',
    });
    await service.provision('t-1');

    expect(repository.markError).toHaveBeenCalledWith('t-1', PROVISIONING_ERROR_MESSAGES.MIGRATE);
    expect(mail.send).not.toHaveBeenCalled();
    expect(repository.markActive).not.toHaveBeenCalled();
  });

  it('el mensaje guardado nunca trae el detalle técnico del error', async () => {
    const { service, repository } = setup();
    repository.createSchema.mockRejectedValue(
      new Error('permission denied for database at postgresql://user:secreta@db:5432/x'),
    );
    await service.provision('t-1');
    const message = String(repository.markError.mock.calls[0]?.[1]);
    expect(message).toBe(PROVISIONING_ERROR_MESSAGES.CREATE_SCHEMA);
    expect(message).not.toMatch(/secreta|postgresql|permission/);
  });

  it('un schema con nombre inválido detiene el proceso antes de migrar', async () => {
    const { service, repository, migrator } = setup();
    repository.findTenant.mockResolvedValue({ ...tenant, schemaName: 'public; DROP SCHEMA x' });
    // El repositorio real lanza en tenantSql; aquí lo simulamos igual.
    repository.createSchema.mockRejectedValue(new Error('Nombre de schema inválido'));
    await service.provision('t-1');
    expect(migrator.migrateSchema).not.toHaveBeenCalled();
    expect(repository.markError).toHaveBeenCalledWith(
      't-1',
      PROVISIONING_ERROR_MESSAGES.CREATE_SCHEMA,
    );
  });

  it('en un reintento no manda otra invitación si el admin ya tiene un enlace vigente', async () => {
    const { service, tokens, mail, repository } = setup();
    tokens.hasValid.mockResolvedValue(true);
    await service.provision('t-1');
    expect(tokens.issue).not.toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
    expect(repository.markActive).toHaveBeenCalled();
  });

  it('no invita a un admin que ya activó su cuenta', async () => {
    const { service, repository, tokens, mail } = setup();
    repository.findFirstAdmin.mockResolvedValue({ ...admin, status: 'ACTIVE' });
    await service.provision('t-1');
    expect(tokens.issue).not.toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('si el correo falla, cierra el enlace para que el reintento lo vuelva a mandar', async () => {
    const { service, tokens, mail, repository, audit } = setup();
    mail.send.mockRejectedValue(new Error('Brevo no responde'));
    await service.provision('t-1');
    expect(tokens.revokeAll).toHaveBeenCalledWith('u-1', 'ACTIVATION');
    expect(audit.log).not.toHaveBeenCalled();
    expect(repository.markError).toHaveBeenCalledWith(
      't-1',
      PROVISIONING_ERROR_MESSAGES.INVITE_ADMIN,
    );
  });

  it('sin administrador el colegio queda en ERROR', async () => {
    const { service, repository } = setup();
    repository.findFirstAdmin.mockResolvedValue(null);
    await service.provision('t-1');
    expect(repository.markError).toHaveBeenCalledWith(
      't-1',
      PROVISIONING_ERROR_MESSAGES.INVITE_ADMIN,
    );
  });

  it('dos llamadas a la vez para el mismo colegio solo lo preparan una vez', async () => {
    const { service, repository } = setup();
    await Promise.all([service.provision('t-1'), service.provision('t-1')]);
    expect(repository.createSchema).toHaveBeenCalledTimes(1);
    expect(service.isRunning('t-1')).toBe(false);
  });

  it('nunca lanza, aunque tampoco se pueda guardar el ERROR', async () => {
    const { service, repository } = setup();
    repository.createSchema.mockRejectedValue(new Error('caída'));
    repository.markError.mockRejectedValue(new Error('la base no responde'));
    await expect(service.provision('t-1')).resolves.toBeUndefined();
    expect(service.isRunning('t-1')).toBe(false);
  });
});
