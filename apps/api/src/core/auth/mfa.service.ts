import { Injectable } from '@nestjs/common';
import type { MfaSetupResponse } from '@nexoedu/shared';
import { generateSecret, generateURI, verify } from 'otplib';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { normalizeEmail } from '../../common/utils/normalize-email';
import { loadMfaConfig } from '../../config/env';
import { AuditService } from '../audit/audit.service';
import { UsersRepository } from '../users/users.repository';
import { invalidMfaCodeField, invalidSession, mfaAlreadyEnabled, mfaNotSetUp } from './auth-errors';
import { decryptSecret, encryptSecret } from './mfa-secret-cipher';
import { isStepReused, MFA_CODE_PATTERN, mfaState } from './mfa.rules';
import { MfaRepository } from './mfa.repository';
import { PasswordHasher } from './password-hasher';
import { invalidPassword } from './password-policy';

/** Lo que se necesita de la cuenta para revisar un código. */
interface MfaAccount {
  id: string;
  mfaSecret: string | null;
  mfaEnabledAt: Date | null;
  mfaLastUsedStep: number | null;
}

// Aceptamos el intervalo anterior y el siguiente, por si el reloj del celular va corrido.
const TOLERANCE_SECONDS = 30;

/** Verificación en dos pasos (TOTP) del superadmin (HU-17). */
@Injectable()
export class MfaService {
  private readonly config = loadMfaConfig();

  constructor(
    private readonly users: UsersRepository,
    private readonly repository: MfaRepository,
    private readonly passwords: PasswordHasher,
    private readonly audit: AuditService,
  ) {}

  /**
   * Genera un secreto nuevo y lo deja pendiente de verificar (reemplaza uno anterior).
   * Pide la contraseña para que una sesión robada no pueda enrolar otro celular.
   * @returns la URI `otpauth://` para el QR.
   * @throws 400 si la contraseña no es la actual y 409 si el MFA ya está activo.
   */
  async setup(current: AuthenticatedUser, currentPassword: string): Promise<MfaSetupResponse> {
    const account = await this.findActive(current.id);
    const { passwordHash } = account;
    if (!passwordHash || !(await this.passwords.verify(currentPassword, passwordHash))) {
      invalidPassword('currentPassword', 'La contraseña actual es incorrecta.');
    }
    if (mfaState(account) === 'ENABLED') throw mfaAlreadyEnabled();

    const secret = generateSecret();
    const encrypted = encryptSecret(secret, this.config.encryptionKey);
    if (!(await this.repository.savePendingSecret(account.id, encrypted))) {
      throw mfaAlreadyEnabled();
    }
    return {
      otpauthUrl: generateURI({ issuer: this.config.issuer, label: account.email, secret }),
    };
  }

  /**
   * Activa el MFA cuando el código coincide con el secreto pendiente.
   * @throws 409 si no hay setup o ya está activo, y 400 en `code` si no coincide.
   */
  async verify(current: AuthenticatedUser, code: string): Promise<void> {
    const account = await this.findActive(current.id);
    const state = mfaState(account);
    if (state === 'ENABLED') throw mfaAlreadyEnabled();
    if (state === 'DISABLED' || !account.mfaSecret) throw mfaNotSetUp();

    const step = await this.matchStep(account.mfaSecret, code);
    const enabled =
      step !== null &&
      (await this.repository.enable(account.id, account.mfaSecret, step, (tx) =>
        this.audit.log(
          { action: 'AUTH_MFA_ENABLED', entityType: 'user', entityId: account.id },
          tx,
        ),
      ));
    if (!enabled) throw invalidMfaCodeField();
  }

  /**
   * Revisa el código del segundo paso del login y lo quema.
   * @returns false si el MFA no está activo, el código no coincide o ya se usó.
   */
  async useLoginCode(account: MfaAccount, code: string): Promise<boolean> {
    if (mfaState(account) !== 'ENABLED' || !account.mfaSecret) return false;
    const step = await this.matchStep(account.mfaSecret, code);
    if (step === null || isStepReused(step, account.mfaLastUsedStep)) return false;
    return this.repository.claimStep(account.id, account.mfaSecret, step);
  }

  /**
   * Soporte: quita el MFA de un superadmin que perdió el celular y le cierra las
   * sesiones. Solo lo llama el script `mfa:disable`; no tiene endpoint a propósito.
   * @returns false si no hay un superadmin con ese correo.
   */
  async disableByEmail(email: string): Promise<boolean> {
    const account = await this.users.findByEmail(normalizeEmail(email));
    if (!account?.isSuperAdmin) return false;
    await this.repository.disable(account.id, (tx) =>
      this.audit.log(
        {
          action: 'AUTH_MFA_DISABLED',
          actorUserId: null,
          entityType: 'user',
          entityId: account.id,
          metadata: { source: 'support-script' },
        },
        tx,
      ),
    );
    return true;
  }

  private async findActive(userId: string) {
    const account = await this.users.findById(userId);
    if (account?.status !== 'ACTIVE') throw invalidSession();
    return account;
  }

  /** Devuelve el intervalo de 30 s en el que coincide el código, o null. */
  private async matchStep(encryptedSecret: string, code: string): Promise<number | null> {
    if (!MFA_CODE_PATTERN.test(code)) return null;
    const result = await verify({
      secret: decryptSecret(encryptedSecret, this.config.encryptionKey),
      token: code,
      epochTolerance: TOLERANCE_SECONDS,
    });
    return result.valid && 'timeStep' in result ? result.timeStep : null;
  }
}
