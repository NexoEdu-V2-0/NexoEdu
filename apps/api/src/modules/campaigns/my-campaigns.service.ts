import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  EnrollmentStatus,
  ErrorCode,
  type CampaignDataUpdate,
  type CampaignOrigin,
  type MyCampaignCard,
  type MyEnrollment,
} from '@nexoedu/shared';
import { AuditService } from '../../core/audit/audit.service';
import { CatalogService } from '../../core/catalogs/catalog.service';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { StudentHistoryService } from '../students/student-history.service';
import { CampaignDocumentsRepository } from './campaign-documents.repository';
import { toMyCampaignDocument } from './campaign-documents.rules';
import { CampaignNotifier } from './campaign-notifier';
import type { EligibleCampaignRow } from './eligibility.repository';
import { bogotaToday } from './eligibility.rules';
import { EligibilityService } from './eligibility.service';
import { MyCampaignsRepository, type CampaignStudentRow } from './my-campaigns.repository';
import {
  applyCampaignData,
  findCampaignDataErrors,
  historyFields,
  sentFields,
  toMyCampaignCard,
  toMyEnrollment,
} from './my-campaigns.rules';

function profileNotFound(): never {
  throw new NotFoundException('No encontramos tu perfil de estudiante en esta institución.');
}

function campaignNotFound(): never {
  throw new NotFoundException('No encontramos esa campaña.');
}

/** Mis campañas del estudiante: verlas, inscribirse y actualizar sus datos (HU-44). */
@Injectable()
export class MyCampaignsService {
  constructor(
    private readonly repository: MyCampaignsRepository,
    private readonly eligibility: EligibilityService,
    private readonly history: StudentHistoryService,
    private readonly catalogs: CatalogService,
    private readonly audit: AuditService,
    private readonly notifier: CampaignNotifier,
    private readonly storage: StorageService,
    private readonly documents: CampaignDocumentsRepository,
  ) {}

  /**
   * Campañas abiertas que el estudiante de la sesión cumple.
   * @param userId Cuenta de la sesión.
   * @returns las tarjetas, Graduados primero.
   * @throws NotFoundException si la cuenta no tiene perfil en su colegio.
   */
  async list(userId: string): Promise<MyCampaignCard[]> {
    const student = await this.findStudent(userId);
    const rows = await this.eligibility.listEligibleCampaigns(student.id);
    return Promise.all(rows.map((row) => this.card(row)));
  }

  /**
   * Campañas en las que el estudiante se inscribió, la más reciente primero.
   * A diferencia de `list`, aquí siguen las cerradas: es donde mira en qué van.
   * @throws NotFoundException si la cuenta no tiene perfil en su colegio.
   */
  async listEnrollments(userId: string): Promise<MyEnrollment[]> {
    const student = await this.findStudent(userId);
    const [rows, open, submissions] = await Promise.all([
      this.repository.listEnrollments(student.id),
      this.eligibility.listEligibleCampaigns(student.id),
      this.documents.listByStudent(student.id),
    ]);
    const now = new Date();
    return Promise.all(
      rows.map(async ({ enrollment, campaign }) =>
        toMyEnrollment(enrollment, campaign, {
          now,
          imageUrl: campaign.imageKey ? await this.storage.getSignedUrl(campaign.imageKey) : null,
          canUpdateData: open.some(
            (c) => c.origin === enrollment.campaignOrigin && c.id === campaign.id,
          ),
          // Una distrital no tiene la columna, así que queda en `null`.
          document:
            'document' in campaign
              ? toMyCampaignDocument(
                  campaign,
                  submissions.find((s) => s.campaignId === campaign.id) ?? null,
                  now,
                )
              : null,
        }),
      ),
    );
  }

  /**
   * Inscribe al estudiante. Si ya estaba inscrito devuelve la tarjeta igual.
   * @throws NotFoundException si la campaña no está abierta, no la cumple o no es de su alcance.
   */
  async enroll(userId: string, origin: CampaignOrigin, id: string): Promise<MyCampaignCard> {
    const student = await this.findStudent(userId);
    const campaign = await this.findOpenCampaign(student.id, origin, id);
    if (campaign.enrollmentStatus === null) {
      await this.repository.enroll(student.id, { origin, id });
      campaign.enrollmentStatus = EnrollmentStatus.ENROLLED;
    }
    return this.card(campaign);
  }

  /**
   * Guarda los datos que pide la campaña y deja la inscripción en `UPDATED`.
   * Si no estaba inscrito, lo inscribe en el mismo paso.
   * @param userId Cuenta de la sesión (queda como autor en el historial).
   * @param input Solo los campos que la campaña pide; `{}` confirma que nada cambió.
   * @returns la tarjeta ya actualizada.
   * @throws NotFoundException si la campaña no está abierta, no la cumple o no es de su alcance.
   * @throws BadRequestException si manda un campo que la campaña no pide, una fecha
   *   futura, un dato que no va con su ocupación o un barrio que no es de la localidad.
   */
  async updateData(
    userId: string,
    origin: CampaignOrigin,
    id: string,
    input: CampaignDataUpdate,
  ): Promise<MyCampaignCard> {
    const student = await this.findStudent(userId);
    const campaign = await this.findOpenCampaign(student.id, origin, id);
    const errors = findCampaignDataErrors(
      input,
      campaign.fieldsToUpdate,
      student.occupationStatus,
      bogotaToday(new Date()),
    );
    if (errors.length > 0) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Revisa los datos de la campaña.',
        details: errors,
      });
    }

    const { id: studentId, ...before } = student;
    const after = applyCampaignData(before, input);
    const fields = sentFields(input);
    if (fields.includes('localityId') || fields.includes('neighborhoodId')) {
      // El barrio tiene que ser de la localidad, aunque solo cambie uno de los dos.
      await this.catalogs.assertValid({
        localityId: after.localityId,
        neighborhoodId: after.neighborhoodId,
      });
    }

    const { changes, completed } = await this.repository.saveCampaignData(
      studentId,
      { origin, id },
      after,
      (tx) =>
        this.history.recordChanges(tx, {
          studentId,
          before,
          after,
          fields: historyFields(input),
          source: 'STUDENT_CAMPAIGN',
          changedByUserId: userId,
        }),
    );
    if (changes.length > 0) {
      // Solo los nombres de los campos: los valores quedan en el historial.
      await this.audit.log({
        action: AuditAction.STUDENT_UPDATED,
        entityType: 'student',
        entityId: studentId,
        metadata: { fields: changes.map((change) => change.field), source: 'STUDENT_CAMPAIGN' },
      });
    }
    if (completed) await this.notifier.onEnrollmentCompleted({ userId, origin, campaignId: id });
    return this.card({ ...campaign, enrollmentStatus: EnrollmentStatus.UPDATED });
  }

  /** Tarjeta con la URL firmada de su portada (o `null` si no tiene). */
  private async card(row: EligibleCampaignRow): Promise<MyCampaignCard> {
    const imageUrl = row.imageKey ? await this.storage.getSignedUrl(row.imageKey) : null;
    return toMyCampaignCard(row, imageUrl);
  }

  private async findStudent(userId: string): Promise<CampaignStudentRow> {
    return (await this.repository.findStudentByUserId(userId)) ?? profileNotFound();
  }

  /**
   * Busca la campaña entre las que el estudiante puede ver hoy. Reusar la
   * consulta de elegibilidad es lo que garantiza el 404 para una campaña de
   * otro colegio, una distrital fuera del alcance, una cerrada o una que no cumple.
   */
  private async findOpenCampaign(
    studentId: string,
    origin: CampaignOrigin,
    id: string,
  ): Promise<EligibleCampaignRow> {
    const campaigns = await this.eligibility.listEligibleCampaigns(studentId);
    return campaigns.find((c) => c.origin === origin && c.id === id) ?? campaignNotFound();
  }
}
