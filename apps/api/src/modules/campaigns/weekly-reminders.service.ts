import { Injectable, Logger } from '@nestjs/common';
import {
  AuditAction,
  CampaignScope,
  getFreshnessLight,
  NotificationType,
  StudentStatus,
} from '@nexoedu/shared';
import { loadMailConfig } from '../../config/env';
import { AuditService } from '../../core/audit/audit.service';
import { MailService } from '../../infrastructure/mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { NotifyInput } from '../notifications/notifications.rules';
import { toCampaignDetail } from './campaigns.rules';
import { bogotaToday, toStudentFilter } from './eligibility.rules';
import { FollowUpRepository, type FollowUpSchool } from './follow-up.repository';
import { WeeklyRemindersRepository } from './weekly-reminders.repository';
import { pickReminders, type PendingCampaign, type WeeklyReminder } from './weekly-reminders.rules';

const DAY_MS = 86_400_000;
/**
 * Se corre cada 7 días, pero miramos 6 hacia atrás: así una corrida que empieza
 * unos minutos antes que la anterior no se salta a todo el mundo.
 */
const QUIET_DAYS = 6;
const bogotaDate = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'long',
  timeZone: 'America/Bogota',
});

/** Cuántos correos salieron y cuántos no, para el log del script y del cron. */
export interface WeeklyReminderResult {
  sent: number;
  failed: number;
  alreadyReminded: number;
  failedSchools: number;
}

/** Recordatorio semanal a quien debe una campaña o está en rojo (HU-51). */
@Injectable()
export class WeeklyRemindersService {
  private readonly logger = new Logger(WeeklyRemindersService.name);

  constructor(
    private readonly repository: WeeklyRemindersRepository,
    private readonly followUp: FollowUpRepository,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Recorre los colegios activos y manda como mucho un correo por estudiante.
   * Si un colegio falla, sigue con los demás.
   * @param now Instante actual; se puede fijar en pruebas.
   * @returns los conteos de toda la corrida.
   */
  async run(now = new Date()): Promise<WeeklyReminderResult> {
    const result = { sent: 0, failed: 0, alreadyReminded: 0, failedSchools: 0 };
    const schools = await this.followUp.listScopeSchools({
      scope: CampaignScope.ALL,
      scopeLocalityIds: [],
      scopeTenantIds: [],
    });
    const district = await this.listDistrictCampaigns(now);

    for (const school of schools) {
      try {
        const campaigns = [
          ...(await this.listInstitutionalCampaigns(school, now)),
          ...district.filter(({ schoolIds }) => schoolIds.has(school.id)),
        ];
        await this.remindSchool(school, campaigns, now, result);
      } catch (error) {
        result.failedSchools++;
        const reason = error instanceof Error ? error.name : 'desconocido';
        this.logger.error(`Fallaron los recordatorios del colegio ${school.id} (${reason})`);
      }
    }
    return result;
  }

  private async remindSchool(
    school: FollowUpSchool,
    campaigns: OpenCampaign[],
    now: Date,
    result: WeeklyReminderResult,
  ): Promise<void> {
    const today = bogotaToday(now);
    const pending: PendingCampaign[] = [];
    for (const { criteria, ...campaign } of campaigns) {
      const { recipients } = await this.followUp.listMissingRecipients(
        [school.schemaName],
        campaign.ref,
        toStudentFilter(criteria, today),
      );
      pending.push({ ...campaign, recipients });
    }

    const students = await this.repository.listStudents(school.schemaName);
    const inactive = new Set(
      students.filter((s) => s.status === StudentStatus.INACTIVE).map((s) => s.userId),
    );
    const red = await this.repository.listActiveAccounts(
      students
        .filter((s) => getFreshnessLight(s.dataUpdatedAt, now) === 'RED')
        .map((s) => s.userId),
    );

    const candidates = pickReminders(pending, red, inactive);
    const reminded = await this.notifications.listRemindedSince(
      candidates.map(({ userId }) => userId),
      new Date(now.getTime() - QUIET_DAYS * DAY_MS),
    );
    result.alreadyReminded += reminded.size;

    const sent: WeeklyReminder[] = [];
    for (const reminder of candidates.filter(({ userId }) => !reminded.has(userId))) {
      try {
        await this.sendMail(school, reminder, today);
        sent.push(reminder);
      } catch {
        result.failed++;
        this.logger.warn('No se pudo enviar o encolar un correo de recordatorio.');
      }
    }
    if (sent.length === 0) return;

    // El aviso se guarda después del correo: así, si el correo falla, la
    // próxima corrida lo vuelve a intentar.
    await this.notify(school.id, sent);
    result.sent += sent.length;
    await this.audit.log({
      action: AuditAction.CAMPAIGN_REMINDER_SENT,
      tenantId: school.id,
      metadata: { weekly: true, emails: sent.length },
    });
  }

  private async sendMail(school: FollowUpSchool, reminder: WeeklyReminder, today: string) {
    const { campaign, userId, email } = reminder;
    const path = campaign ? '/student/campaigns' : '/student/profile';
    await this.mail.sendReminder(
      {
        to: email,
        template: 'CAMPAIGN_REMINDER',
        data: {
          campaignTitle: campaign?.title ?? '',
          schoolName: campaign?.schoolName ?? school.name,
          campaignUrl: `${loadMailConfig().webBaseUrl}${path}`,
          endsAt: campaign?.endsAt ? bogotaDate.format(campaign.endsAt) : '',
        },
      },
      `weekly_reminder_${userId}_${today}`,
    );
  }

  /** Aviso dentro de la app; también es la marca de "ya se le recordó esta semana". */
  private async notify(tenantId: string, sent: WeeklyReminder[]): Promise<void> {
    const base = { type: NotificationType.CAMPAIGN_REMINDER, tenantId };
    const notices: [boolean, NotifyInput][] = [
      [
        true,
        {
          ...base,
          title: 'Tienes una campaña pendiente',
          body: 'Entra a Mis campañas para actualizar tus datos.',
          link: '/student/campaigns',
        },
      ],
      [
        false,
        {
          ...base,
          title: 'Revisa tus datos',
          body: 'Hace tiempo que no actualizas tu información.',
          link: '/student/profile',
        },
      ],
    ];
    for (const [hasCampaign, notice] of notices) {
      const userIds = sent
        .filter(({ campaign }) => Boolean(campaign) === hasCampaign)
        .map(({ userId }) => userId);
      await this.notifications.notifyMany(userIds, notice);
    }
  }

  private async listInstitutionalCampaigns(
    school: FollowUpSchool,
    now: Date,
  ): Promise<OpenCampaign[]> {
    const rows = await this.repository.listOpenInstitutional(school.schemaName, now);
    return rows.map((row) => ({
      ref: { origin: 'INSTITUTIONAL', id: row.id },
      title: row.title,
      schoolName: school.name,
      endsAt: row.endsAt,
      isSystemCampaign: row.isSystemCampaign,
      criteria: toCampaignDetail(row, now).criteria,
    }));
  }

  private async listDistrictCampaigns(now: Date) {
    const rows = await this.repository.listOpenDistrict(now);
    return Promise.all(
      rows.map(async (row) => ({
        ref: { origin: 'DISTRICT' as const, id: row.id },
        title: row.title,
        schoolName: 'La Alcaldía de Barranquilla',
        endsAt: row.endsAt,
        isSystemCampaign: false,
        criteria: toCampaignDetail(row, now).criteria,
        schoolIds: new Set((await this.followUp.listScopeSchools(row)).map(({ id }) => id)),
      })),
    );
  }
}

/** Campaña abierta antes de saber quién la debe. */
type OpenCampaign = Omit<PendingCampaign, 'recipients'> & {
  criteria: Parameters<typeof toStudentFilter>[0];
};
