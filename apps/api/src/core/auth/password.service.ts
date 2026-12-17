import { GoneException, Injectable, Logger } from '@nestjs/common';
import {
  ErrorCode,
  type ChangePasswordRequest,
  type ForgotPasswordResponse,
  type ResetPasswordRequest,
} from '@nexoedu/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { loadMailConfig } from '../../config/env';
import { MailService } from '../../infrastructure/mail/mail.service';
import { AuditService } from '../audit/audit.service';
import { UsersRepository } from '../users/users.repository';
import { invalidSession } from './auth-errors';
import { hashToken, OneTimeTokenService } from './one-time-token.service';
import { PasswordHasher } from './password-hasher';
import { assertPasswordPolicy, invalidPassword } from './password-policy';
import { PasswordRepository } from './password.repository';

const RESET_TTL_MS = 60 * 60 * 1000;

function invalidResetLink(): GoneException {
  return new GoneException({
    code: ErrorCode.TOKEN_EXPIRED_OR_USED,
    message: 'El enlace no es válido o ya venció.',
  });
}

function incorrectPassword(): never {
  invalidPassword('currentPassword', 'La contraseña actual es incorrecta.');
}

/** Recupera y cambia credenciales de cuentas activas. */
@Injectable()
export class PasswordService {
  private readonly logger = new Logger(PasswordService.name);

  constructor(
    private readonly users: UsersRepository,
    private readonly tokens: OneTimeTokenService,
    private readonly passwords: PasswordHasher,
    private readonly repository: PasswordRepository,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  /** Acepta la petición antes de consultar la cuenta y usar el proveedor de correo. */
  requestReset(email: string): ForgotPasswordResponse {
    void this.sendReset(email).catch(() =>
      this.logger.warn('No se pudo procesar el correo de restablecimiento.'),
    );
    return {
      message:
        'Si el correo corresponde a una cuenta activa, recibirás un enlace para restablecer tu contraseña.',
    };
  }

  /** Consume un enlace válido y revoca todas las sesiones; devuelve 410 si perdió vigencia. */
  async reset(input: ResetPasswordRequest): Promise<void> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(input.token)) throw invalidResetLink();
    const tokenHash = hashToken(input.token);
    const account = await this.repository.findResetAccount(tokenHash);
    if (!account) throw invalidResetLink();
    assertPasswordPolicy(input.newPassword, 'newPassword');
    const passwordHash = await this.passwords.hash(input.newPassword);
    const reset = await this.repository.reset(account.userId, tokenHash, passwordHash, (tx) =>
      this.audit.log(
        { action: 'AUTH_PASSWORD_RESET', entityType: 'user', entityId: account.userId },
        tx,
      ),
    );
    if (!reset) throw invalidResetLink();
  }

  /** Verifica la contraseña actual y conserva la sesión que pidió el cambio. */
  async change(user: AuthenticatedUser, input: ChangePasswordRequest): Promise<void> {
    const account = await this.users.findById(user.id);
    if (account?.status !== 'ACTIVE') throw invalidSession();
    const previous = account.passwordHash;
    if (!previous || !(await this.passwords.verify(input.currentPassword, previous)))
      incorrectPassword();
    assertPasswordPolicy(input.newPassword, 'newPassword');
    const next = await this.passwords.hash(input.newPassword);
    const result = await this.repository.change(user.id, user.sessionId, previous, next, (tx) =>
      this.audit.log(
        {
          action: 'AUTH_PASSWORD_CHANGED',
          entityType: 'user',
          entityId: user.id,
          tenantId: user.tenantId,
        },
        tx,
      ),
    );
    if (result === 'invalid-session') throw invalidSession();
    if (result === 'password-changed') incorrectPassword();
  }

  private async sendReset(email: string): Promise<void> {
    const account = await this.users.findByEmail(email);
    if (account?.status !== 'ACTIVE') return;
    await this.tokens.issue(account.id, 'PASSWORD_RESET', RESET_TTL_MS, (token) =>
      this.mail.send({
        to: account.email,
        template: 'PASSWORD_RESET',
        data: { resetUrl: `${loadMailConfig().webBaseUrl}/reset-password/${token}` },
      }),
    );
  }
}
