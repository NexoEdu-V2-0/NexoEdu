import { Injectable, Logger } from '@nestjs/common';
import { NotificationType } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { loadMailConfig } from '../../config/env';
import { MailService } from '../../infrastructure/mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StudentIdentityService } from '../students/student-identity.service';
import { ExitRequestsRepository } from './exit-requests.repository';

/**
 * Avisos de los trámites. Siempre salen después de guardar: si un aviso falla, el
 * trámite queda hecho y solo se anota en el log, sin datos del estudiante.
 */
@Injectable()
export class ExitRequestNotifier {
  private readonly logger = new Logger(ExitRequestNotifier.name);

  constructor(
    private readonly repository: ExitRequestsRepository,
    private readonly notifications: NotificationsService,
    private readonly identities: StudentIdentityService,
    private readonly mail: MailService,
  ) {}

  /** Le avisa en la página a los administradores del colegio que llegó una solicitud. */
  async onCreated(): Promise<void> {
    await this.attempt('avisar de una solicitud nueva', async () => {
      const { id: tenantId } = RequestContext.getTenantOrThrow();
      await this.notifications.notifyMany(await this.repository.findAdminUserIds(tenantId), {
        type: NotificationType.EXIT_REQUEST,
        title: 'Nueva solicitud de traslado o retiro',
        // Sin el nombre: la campana se ve en cualquier pantalla y son datos de un menor.
        body: 'Un estudiante envió una solicitud. Revísala y dale respuesta.',
        link: '/admin/exit-requests',
        tenantId,
      });
    });
  }

  /** Le avisa al estudiante, en la página y por correo, que no aceptaron su solicitud. */
  async onRejected(userId: string, decisionNote: string): Promise<void> {
    await this.attempt('avisar en la página de un rechazo', () =>
      this.notifications.notify(userId, {
        type: NotificationType.EXIT_REQUEST,
        title: 'Tu solicitud no fue aceptada',
        body: 'Entra a Mis trámites para ver la respuesta de tu institución.',
        link: '/student/requests',
        tenantId: RequestContext.getTenantOrThrow().id,
      }),
    );
    await this.attempt('enviar el correo de un rechazo', async () => {
      const email = await this.findAccountEmail(userId);
      await this.mail.send({
        to: email,
        template: 'EXIT_REQUEST_REJECTED',
        data: {
          schoolName: await this.identities.findCurrentSchoolName(),
          decisionNote,
          requestsUrl: `${loadMailConfig().webBaseUrl}/student/requests`,
        },
      });
    });
  }

  /** Le avisa al estudiante que quedó retirado. Solo por correo: ya no puede entrar. */
  async onWithdrawn(userId: string): Promise<void> {
    await this.attempt('enviar el correo de un retiro', async () => {
      const email = await this.findAccountEmail(userId);
      await this.mail.send({
        to: email,
        template: 'STUDENT_WITHDRAWN',
        data: { schoolName: await this.identities.findCurrentSchoolName() },
      });
    });
  }

  private async findAccountEmail(userId: string): Promise<string> {
    const email = (await this.identities.findEmailsByUserIds([userId])).get(userId);
    if (!email) throw new Error('La cuenta no existe.');
    return email;
  }

  private async attempt(action: string, send: () => Promise<unknown>): Promise<void> {
    try {
      await send();
    } catch {
      this.logger.warn(`No se pudo ${action}.`);
    }
  }
}
