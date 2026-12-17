import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  ErrorCode,
  NotificationType,
  type CampaignOrigin,
  type CampaignReminderResponse,
  type CampaignReminderTooSoonDetails,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { loadMailConfig } from '../../config/env';
import { AuditService } from '../../core/audit/audit.service';
import { MailService } from '../../infrastructure/mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CampaignRemindersRepository } from './campaign-reminders.repository';
import { bogotaToday } from './eligibility.rules';
import { FollowUpService } from './follow-up.service';

const DAY_MS = 86_400_000;
const STUDENT_CAMPAIGNS = '/student/campaigns';
const bogotaDate = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'long',
  timeZone: 'America/Bogota',
});

/** Envía un recordatorio manual a los estudiantes que aún deben actualizar sus datos. */
@Injectable()
export class CampaignRemindersService {
  private readonly logger = new Logger(CampaignRemindersService.name);

  constructor(
    private readonly followUp: FollowUpService,
    private readonly repository: CampaignRemindersRepository,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  /** Emite los avisos, encola los correos y devuelve los conteos. Responde 409 durante la espera. */
  async remind(origin: CampaignOrigin, id: string): Promise<CampaignReminderResponse> {
    const { recipients, skippedPendingActivation, title, schoolName, endsAt } =
      await this.followUp.listMissingRecipients(origin, id);
    const ref = { origin, id };
    const reservation = await this.repository.reserve(ref);
    if (!reservation) throw new NotFoundException('No encontramos esa campaña.');
    const { previousAt, reservedAt } = reservation;
    if (!reservedAt) {
      const details: CampaignReminderTooSoonDetails = {
        nextAllowedAt: new Date(previousAt!.getTime() + DAY_MS).toISOString(),
      };
      throw new ConflictException({
        code: ErrorCode.REMINDER_TOO_SOON,
        message: 'Espera 24 horas antes de volver a enviar un recordatorio.',
        details,
      });
    }

    let notified: number;
    try {
      notified = await this.notifications.notifyMany(
        recipients.map(({ userId }) => userId),
        {
          type: NotificationType.CAMPAIGN_REMINDER,
          title: 'Tienes una campaña pendiente',
          body: 'Entra a Mis campañas para actualizar tus datos.',
          link: STUDENT_CAMPAIGNS,
          tenantId: RequestContext.get().tenant?.id ?? null,
        },
      );
    } catch {
      await this.repository.restore(ref, reservedAt, previousAt);
      throw new InternalServerErrorException('No se pudieron crear los avisos del recordatorio.');
    }

    let emailsQueued = 0;
    const date = bogotaToday(reservedAt);
    const data = {
      campaignTitle: title,
      schoolName,
      campaignUrl: `${loadMailConfig().webBaseUrl}${STUDENT_CAMPAIGNS}`,
      endsAt: endsAt ? bogotaDate.format(endsAt) : '',
    };
    for (const { email, userId } of recipients) {
      try {
        const queued = await this.mail.sendReminder(
          { to: email, template: 'CAMPAIGN_REMINDER', data },
          `reminder_${id}_${userId}_${date}`,
        );
        if (queued) emailsQueued++;
      } catch {
        this.logger.warn('No se pudo enviar o encolar un correo de recordatorio.');
      }
    }

    const counts = { notified, emailsQueued, skippedPendingActivation };
    await this.audit.log({ action: AuditAction.CAMPAIGN_REMINDER_SENT, metadata: counts });
    return counts;
  }
}
