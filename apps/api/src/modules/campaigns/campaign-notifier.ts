import { Injectable, Logger } from '@nestjs/common';
import type { CampaignOrigin } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { MailService } from '../../infrastructure/mail/mail.service';
import { CampaignsRepository } from './campaigns.repository';

interface CompletedEnrollment {
  userId: string;
  origin: CampaignOrigin;
  campaignId: string;
}

/** Envía la confirmación de una inscripción que acaba de pasar a `UPDATED`. */
@Injectable()
export class CampaignNotifier {
  private readonly logger = new Logger(CampaignNotifier.name);

  constructor(
    private readonly repository: CampaignsRepository,
    private readonly mail: MailService,
  ) {}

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
      await this.mail.send({
        to: recipient.user.email,
        template: 'CAMPAIGN_CONFIRMATION',
        data: {
          campaignTitle: campaign.title,
          schoolName: recipient.tenant.name,
          emailMessage: campaign.emailMessage,
        },
      });
    } catch {
      this.logger.warn('No se pudo enviar o encolar un correo de confirmación de campaña.');
    }
  }
}
