import { ErrorCode, Role } from '@nexoedu/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import type { MailTemplateHooks } from '../../infrastructure/mail/mail-template.hooks';
import type { MailService } from '../../infrastructure/mail/mail.service';
import type { AuditService } from '../audit/audit.service';
import type { UsersRepository } from '../users/users.repository';
import type { ActivationStudentRepository } from './activation-student.repository';
import { ActivationService } from './activation.service';
import type { AuthService } from './auth.service';
import type { OneTimeTokenRepository } from './one-time-token.repository';
import type { OneTimeTokenService } from './one-time-token.service';
import type { PasswordHasher } from './password-hasher';

const account = { id: 'u1', email: 'a@x.test', status: 'PENDING_ACTIVATION' };
const membership = {
  role: Role.STUDENT,
  tenant: { id: 't1', name: 'IED Prueba', status: 'ACTIVE' },
};
const data = { tenantId: 't1', userId: 'u1' };

function setup() {
  let hooks: MailTemplateHooks = {};
  const users = {
    findById: vi.fn().mockResolvedValue(account),
    findActiveMembershipWithTenant: vi.fn().mockResolvedValue(membership),
  };
  const tokens = {
    issue: vi.fn().mockResolvedValue('token-nuevo'),
    revokeAll: vi.fn().mockResolvedValue(undefined),
  };
  const mail = {
    send: vi.fn().mockResolvedValue(undefined),
    registerTemplateHooks: vi.fn((_template: string, registered: MailTemplateHooks) => {
      hooks = registered;
    }),
  };
  const service = new ActivationService(
    {} as OneTimeTokenRepository,
    users as unknown as UsersRepository,
    {} as ActivationStudentRepository,
    {} as PasswordHasher,
    {} as AuthService,
    tokens as unknown as OneTimeTokenService,
    mail as unknown as MailService,
    { log: vi.fn() } as unknown as AuditService,
  );
  service.onModuleInit();
  return { service, users, tokens, mail, hooks: () => hooks };
}

const resend = (service: ActivationService) =>
  runWithRequestContext(
    {
      correlationId: 'c',
      ip: '',
      tenant: { id: 't1', schemaName: 'tenant_0123456789ab', accessMode: 'NORMAL' },
    },
    () => service.resendStudentInvitation('u1'),
  );

beforeEach(() => vi.stubEnv('WEB_BASE_URL', 'http://web.test'));
afterEach(() => vi.unstubAllEnvs());

describe('ActivationService: invitación de estudiante', () => {
  it('encola sin enlace ni token', async () => {
    const { service, mail, tokens } = setup();
    await resend(service);
    expect(mail.send).toHaveBeenCalledWith({
      to: account.email,
      template: 'STUDENT_INVITATION',
      data,
    });
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('con la cuenta ya activa responde 410 y no encola', async () => {
    const { service, users, mail } = setup();
    users.findById.mockResolvedValue({ ...account, status: 'ACTIVE' });
    await expect(resend(service)).rejects.toMatchObject({
      status: 410,
      response: { code: ErrorCode.TOKEN_EXPIRED_OR_USED },
    });
    expect(mail.send).not.toHaveBeenCalled();
  });

  it.each([
    ['la cuenta ya está activa', { ...account, status: 'ACTIVE' }, membership],
    ['es de otro colegio', account, { ...membership, tenant: { ...membership.tenant, id: 't2' } }],
    ['le corrigieron el correo', { ...account, email: 'nuevo@example.test' }, membership],
    ['no es estudiante', account, { ...membership, role: Role.INSTITUTION_ADMIN }],
  ])('prepare devuelve null si %s', async (_case, found, current) => {
    const { users, tokens, hooks } = setup();
    users.findById.mockResolvedValue(found);
    users.findActiveMembershipWithTenant.mockResolvedValue(current);
    await expect(hooks().prepare?.(data, account.email)).resolves.toBeNull();
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('prepare emite el token y arma el enlace', async () => {
    const { hooks } = setup();
    await expect(hooks().prepare?.(data, account.email)).resolves.toEqual({
      schoolName: 'IED Prueba',
      activationUrl: 'http://web.test/activate/token-nuevo',
    });
  });

  it('si falla un intento cierra el enlace emitido', async () => {
    const { tokens, hooks } = setup();
    await hooks().onAttemptFailed?.(data);
    expect(tokens.revokeAll).toHaveBeenCalledWith('u1', 'ACTIVATION');
  });
});
