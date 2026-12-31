import { Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common';
import {
  ErrorCode,
  Role,
  type ActivateAccountRequest,
  type ActivationInfoResponse,
} from '@nexoedu/shared';
import { RequestContext, runWithRequestContext } from '../../common/context/request-context';
import { loadMailConfig } from '../../config/env';
import type { MailData } from '../../infrastructure/mail/mail-template.hooks';
import { MailService } from '../../infrastructure/mail/mail.service';
import { AuditService } from '../audit/audit.service';
import { UsersRepository } from '../users/users.repository';
import { invalidActivationLink } from './activation-errors';
import { isMinorOn } from './activation.rules';
import { AuthService } from './auth.service';
import { OneTimeTokenRepository } from './one-time-token.repository';
import { ACTIVATION_TOKEN_TTL_MS, OneTimeTokenService, hashToken } from './one-time-token.service';
import { assertPasswordPolicy } from './password-policy';
import { PasswordHasher } from './password-hasher';
import { ActivationStudentRepository } from './activation-student.repository';

const bogotaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Lo que necesita la carga masiva para encolar una invitación. */
export interface StudentInvitationJob {
  userId: string;
  email: string;
  tenantId: string;
  /** Lote que creó al estudiante; con él se anota el resultado del envío. */
  batchId: string;
  /** Id del trabajo en la cola. */
  jobId: string;
}

/** Consulta y activa cuentas a partir de una invitación vigente. */
@Injectable()
export class ActivationService implements OnModuleInit {
  constructor(
    private readonly invitations: OneTimeTokenRepository,
    private readonly users: UsersRepository,
    private readonly students: ActivationStudentRepository,
    private readonly passwords: PasswordHasher,
    private readonly auth: AuthService,
    private readonly tokens: OneTimeTokenService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  /**
   * El token de la invitación se emite cuando el correo va a salir y no al
   * encolarlo: con el límite diario puede esperar días y llegaría vencido.
   */
  onModuleInit(): void {
    this.mail.registerTemplateHooks('STUDENT_INVITATION', {
      prepare: (data, to) => this.prepareStudentInvitation(data, to),
      // El enlace que no salió se cierra; el siguiente intento emite otro.
      onAttemptFailed: ({ userId }) =>
        userId ? this.tokens.revokeAll(userId, 'ACTIVATION') : Promise.resolve(),
    });
  }

  /** Devuelve los datos del formulario o lanza 410 si la invitación perdió vigencia. */
  async inspect(token: string): Promise<ActivationInfoResponse> {
    const { account, membership } = await this.resolveInvitation(token);
    let requiresGuardianConsent = false;
    if (membership.role === Role.STUDENT) {
      const birthDate = await runWithRequestContext(
        {
          ...RequestContext.get(),
          tenant: {
            id: membership.tenant.id,
            schemaName: membership.tenant.schemaName,
            accessMode: 'NORMAL',
          },
        },
        () => this.students.findBirthDate(account.id),
      );
      if (!birthDate) throw invalidActivationLink();

      requiresGuardianConsent = isMinorOn(
        birthDate.toISOString().slice(0, 10),
        bogotaDate.format(new Date()),
      );
    }
    return { email: account.email, requiresGuardianConsent };
  }

  /** Activa la cuenta una sola vez y devuelve la sesión que se entregará al navegador. */
  async activate(input: ActivateAccountRequest, userAgent?: string) {
    const { account, tokenHash } = await this.resolveInvitation(input.token);
    assertPasswordPolicy(input.password, 'password');
    const passwordHash = await this.passwords.hash(input.password);
    const activated = await this.invitations.activateAccount(account.id, tokenHash, passwordHash);
    if (!activated) throw invalidActivationLink();
    return this.auth.openActivatedSession(account.id, passwordHash, userAgent);
  }

  /**
   * Reenvía la invitación de un estudiante pendiente del colegio de la petición.
   * El enlace no viaja aquí: lo arma `prepare` cuando el correo va a salir.
   * @throws 404 si la cuenta no tiene una membresía de estudiante en ese colegio.
   * @throws 410 si la cuenta ya no está pendiente de activación.
   */
  async resendStudentInvitation(userId: string): Promise<void> {
    const { id: tenantId } = RequestContext.getTenantOrThrow();
    const membership = await this.users.findActiveMembershipWithTenant(userId);
    const account = await this.users.findById(userId);
    if (!account || membership?.role !== Role.STUDENT || membership.tenant.id !== tenantId) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'No encontramos ese estudiante.',
      });
    }
    // Se revisa antes de encolar para que el administrador se entere ahora mismo.
    if (account.status !== 'PENDING_ACTIVATION') throw invalidActivationLink();

    await this.mail.send({
      to: account.email,
      template: 'STUDENT_INVITATION',
      data: { tenantId, userId: account.id },
    });
    await this.audit.log({ action: 'STUDENT_INVITED', entityType: 'user', entityId: account.id });
  }

  /**
   * Encola la invitación de un estudiante creado por un lote. No revisa la cuenta
   * ni usa el contexto de la petición: `prepare` la revisa al enviar. No audita
   * cada una porque la carga ya deja `IMPORT_CONFIRMED` con sus conteos.
   * @throws si la cola no la recibe o, sin Redis, si el envío falla.
   */
  async enqueueStudentInvitation(job: StudentInvitationJob): Promise<void> {
    const { userId, email, tenantId, batchId, jobId } = job;
    await this.mail.send(
      { to: email, template: 'STUDENT_INVITATION', data: { tenantId, userId, batchId } },
      { jobId },
    );
  }

  /** Vuelve a revisar la cuenta y, si sigue pendiente en ese colegio, arma el enlace. */
  private async prepareStudentInvitation({ userId, tenantId }: MailData, to: string) {
    if (!userId || !tenantId) return null;
    const account = await this.users.findById(userId);
    const membership = await this.users.findActiveMembershipWithTenant(userId);
    if (
      account?.status !== 'PENDING_ACTIVATION' ||
      // Corrigieron el correo mientras este esperaba en la cola: el enlace ya no va aquí.
      account.email !== to ||
      membership?.role !== Role.STUDENT ||
      membership.tenant.id !== tenantId ||
      membership.tenant.status !== 'ACTIVE'
    ) {
      return null;
    }
    const token = await this.tokens.issue(userId, 'ACTIVATION', ACTIVATION_TOKEN_TTL_MS);
    return {
      schoolName: membership.tenant.name,
      activationUrl: `${loadMailConfig().webBaseUrl}/activate/${token}`,
    };
  }

  private async resolveInvitation(token: string) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw invalidActivationLink();

    const tokenHash = hashToken(token);
    const invitation = await this.invitations.findActivationAccount(tokenHash);
    if (!invitation) throw invalidActivationLink();

    const account = invitation.user;
    const membership = await this.users.findActiveMembershipWithTenant(account.id);
    if (membership?.tenant.status !== 'ACTIVE') throw invalidActivationLink();
    return { account, membership, tokenHash };
  }
}
