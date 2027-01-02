import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  CampaignOrigin,
  CampaignStatus,
  currentStageIndex,
  NOTIFICATION_BODY_MAX_LENGTH,
  NotificationType,
  type AdvanceCampaignStageRequest,
  type CampaignDetail,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { loadMailConfig } from '../../config/env';
import { AuditService } from '../../core/audit/audit.service';
import { MailService } from '../../infrastructure/mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { advanceStage, type StagedCampaign } from './campaign-stages.rules';
import { CampaignStagesRepository } from './campaign-stages.repository';
import { CampaignsRepository } from './campaigns.repository';
import { campaignNoticeTitle } from './campaigns.rules';
import { CampaignsService } from './campaigns.service';
import { FollowUpRepository } from './follow-up.repository';

/** Etapas de una campaña: pasar a la siguiente y avisar a los inscritos (HU-113). */
@Injectable()
export class CampaignStagesService {
  private readonly logger = new Logger(CampaignStagesService.name);

  constructor(
    private readonly repository: CampaignStagesRepository,
    private readonly campaigns: CampaignsService,
    private readonly campaignRows: CampaignsRepository,
    private readonly followUp: FollowUpRepository,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Pasa la campaña a la etapa siguiente y avisa a los inscritos.
   * @param origin Define dónde vive la campaña; lo fija la ruta, no el cliente.
   * @throws NotFoundException si la campaña no existe o es de otro colegio.
   * @throws ConflictException 409 `CAMPAIGN_STAGE_CONFLICT` si no se puede avanzar.
   */
  async advance(
    origin: CampaignOrigin,
    id: string,
    input: AdvanceCampaignStageRequest,
  ): Promise<CampaignDetail> {
    const district = origin === CampaignOrigin.DISTRICT;
    const next = (row: (StagedCampaign & { status: CampaignStatus }) | null, now: Date) => {
      if (!row) throw new NotFoundException('No encontramos esa campaña.');
      return { stages: advanceStage(row, row.status !== CampaignStatus.DRAFT, input, now) };
    };
    // Las dos ediciones leen y guardan bajo un candado, así dos clics no saltan una etapa.
    if (district) await this.campaignRows.updateDistrict(id, next);
    else await this.campaignRows.updateInstitutional(id, async (row, now) => next(row, now));

    const campaign = await this.campaigns.find(id, district);
    await this.audit.log({
      action: AuditAction.CAMPAIGN_STAGE_ADVANCED,
      entityType: 'campaign',
      entityId: id,
      metadata: { origin, stage: currentStageIndex(campaign.stages) + 1 },
    });
    try {
      await this.announce(campaign, input.sendEmail);
    } catch {
      // La etapa ya quedó guardada y se ve en Mis inscripciones aunque el aviso falle.
      this.logger.warn(`No se pudo avisar la nueva etapa de la campaña ${id}.`);
    }
    return campaign;
  }

  /** Deja el aviso en la campana y, si lo pidieron, manda el correo. */
  private async announce(campaign: CampaignDetail, sendEmail: boolean): Promise<void> {
    const { origin, id } = campaign;
    const index = currentStageIndex(campaign.stages);
    const stage = campaign.stages[index]!;
    const schools = await this.targetSchools(campaign);

    const studentIds: string[] = [];
    const schoolsWithStudents: string[] = [];
    for (const school of schools) {
      const ids = await this.repository.listEnrolledUserIds(school.schemaName, { origin, id });
      if (ids.length > 0) schoolsWithStudents.push(school.id);
      studentIds.push(...ids);
    }
    const accounts = await this.repository.listActiveAccounts(studentIds);

    const notice = {
      type: NotificationType.CAMPAIGN_NEW,
      title: campaignNoticeTitle(`${stage.name}: `, campaign.title),
      body: stage.message.slice(0, NOTIFICATION_BODY_MAX_LENGTH),
      tenantId:
        origin === CampaignOrigin.INSTITUTIONAL ? RequestContext.getTenantOrThrow().id : null,
    };
    const link = `/student/campaigns/enrollments/${origin}/${id}`;
    await this.notifications.notifyMany(
      accounts.map((account) => account.id),
      { ...notice, link },
    );
    // En una distrital también se entera la institución; en la suya, ella misma la movió.
    if (origin === CampaignOrigin.DISTRICT) {
      await this.notifications.notifyMany(
        await this.repository.listAdminUserIds(schoolsWithStudents),
        { ...notice, link: `/admin/campaigns/district/${id}` },
      );
    }
    if (!sendEmail) return;
    const data = {
      campaignTitle: campaign.title,
      stageName: stage.name,
      stageMessage: stage.message,
      campaignUrl: `${loadMailConfig().webBaseUrl}${link}`,
    };
    for (const account of accounts) {
      try {
        await this.mail.send(
          { to: account.email, template: 'CAMPAIGN_STAGE', data },
          { jobId: `stage_${id}_${index}_${account.id}` },
        );
      } catch {
        this.logger.warn('No se pudo enviar o encolar un correo de nueva etapa.');
      }
    }
  }

  /** Colegios donde buscar inscritos: el de la sesión o los del alcance de la distrital. */
  private async targetSchools(campaign: CampaignDetail) {
    if (campaign.origin === CampaignOrigin.DISTRICT) {
      return this.followUp.listScopeSchools({
        scope: campaign.scope,
        scopeLocalityIds: campaign.scopeLocalityIds,
        scopeTenantIds: campaign.scopeTenantIds,
      });
    }
    const { id, schemaName } = RequestContext.getTenantOrThrow();
    return [{ id, schemaName }];
  }
}
