import { Injectable, Logger } from '@nestjs/common';
import { currentStageIndex, NotificationType, type CampaignOrigin } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { MailService } from '../../infrastructure/mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { toCampaignStages } from './campaign-stages.rules';
import { CampaignsRepository } from './campaigns.repository';
import { campaignNoticeTitle } from './campaigns.rules';
import { FollowUpService } from './follow-up.service';

interface CompletedEnrollment {
  userId: string;
  origin: CampaignOrigin;
  campaignId: string;
}

/** Avisos que salen de las campañas: publicación nueva e inscripción completada. */
@Injectable()
export class CampaignNotifier {
  private readonly logger = new Logger(CampaignNotifier.name);

  constructor(
    private readonly repository: CampaignsRepository,
    private readonly mail: MailService,
    private readonly followUp: FollowUpService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Deja el aviso en la campana de quienes pueden ver la campaña y todavía no
   * han actualizado sus datos (solo cuentas activas). Si falla, la campaña
   * queda publicada igual.
   * @param campaign Origen, id y título de la campaña recién publicada.
   */
  async onCampaignPublished(campaign: {
    origin: CampaignOrigin;
    id: string;
    title: string;
  }): Promise<void> {
    const { origin, id, title } = campaign;
    try {
      const { recipients } = await this.followUp.listMissingRecipients(origin, id);
      await this.notifications.notifyMany(
        recipients.map(({ userId }) => userId),
        {
          type: NotificationType.CAMPAIGN_NEW,
          title: campaignNoticeTitle('Nueva campaña: ', title),
          body: 'Entra a Mis campañas para verla y actualizar tus datos.',
          link: '/student/campaigns',
          // Una distrital llega a varios colegios, así que no se amarra a ninguno.
          tenantId: origin === 'INSTITUTIONAL' ? RequestContext.getTenantOrThrow().id : null,
        },
      );
    } catch {
      this.logger.warn(`No se pudo crear el aviso de la campaña ${id}.`);
    }
  }

  /**
   * Encola el correo después del commit. Si el correo falla, la inscripción
   * queda guardada y el error se registra sin datos del estudiante.
   * @param enrollment Cuenta y campaña de la inscripción completada.
   */
  async onEnrollmentCompleted(enrollment: CompletedEnrollment): Promise<void> {
    const { userId, origin, campaignId } = enrollment;
    try {
      const { id: tenantId } = RequestContext.getTenantOrThrow();
      const [recipient, campaign] = await Promise.all([
        this.repository.findConfirmationRecipient(userId, tenantId),
        this.repository.find(campaignId, origin === 'DISTRICT'),
      ]);
      if (!recipient || !campaign) {
        this.logger.warn(
          'No se encontró el destinatario o la campaña para el correo de confirmación.',
        );
        return;
      }
      const stages = toCampaignStages(campaign);
      await this.mail.send({
        to: recipient.user.email,
        template: 'CAMPAIGN_CONFIRMATION',
        data: {
          campaignTitle: campaign.title,
          schoolName: recipient.tenant.name,
          emailMessage: campaign.emailMessage,
          nextStage: stages[currentStageIndex(stages) + 1]?.name ?? '',
        },
      });
    } catch {
      this.logger.warn('No se pudo enviar o encolar un correo de confirmación de campaña.');
    }
  }
}
