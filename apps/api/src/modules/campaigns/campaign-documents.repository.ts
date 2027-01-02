import { Injectable } from '@nestjs/common';
import {
  CampaignDocumentStatus,
  CampaignOrigin,
  type CampaignDocumentFilter,
} from '@nexoedu/shared';
import { Prisma } from '../../generated/tenant/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import type { StoredDocument } from './campaign-documents.rules';

/** Inscritos que siguen en el colegio. Es la misma regla de los avisos de etapa. */
function enrolledWhere(campaignId: string, status?: CampaignDocumentFilter) {
  const where: Prisma.StudentWhereInput = {
    status: { not: 'INACTIVE' },
    campaignEnrollments: {
      some: { campaignOrigin: CampaignOrigin.INSTITUTIONAL, campaignId },
    },
  };
  if (status === 'PENDING') where.campaignDocuments = { none: { campaignId } };
  else if (status) where.campaignDocuments = { some: { campaignId, status } };
  return where;
}

/** Persistencia del documento de una campaña y de lo que devuelven los estudiantes (HU-114). */
@Injectable()
export class CampaignDocumentsRepository {
  constructor(private readonly tenants: TenantPrismaFactory) {}

  /** Campaña del colegio de la petición, o `null`. */
  findCampaign(id: string) {
    return this.tenants.forCurrentTenant().campaign.findUnique({ where: { id } });
  }

  /**
   * Campaña en la que el estudiante de la cuenta está inscrito, con lo que devolvió.
   * @returns `null` si no está inscrito, si no existe o si es de otro colegio.
   */
  async findEnrolled(userId: string, campaignId: string) {
    const db = this.tenants.forCurrentTenant();
    const student = await db.student.findFirst({
      where: { userId, ...enrolledWhere(campaignId) },
      select: { id: true, campaignDocuments: { where: { campaignId } } },
    });
    const campaign = student && (await db.campaign.findUnique({ where: { id: campaignId } }));
    if (!student || !campaign) return null;
    return { studentId: student.id, campaign, submission: student.campaignDocuments[0] ?? null };
  }

  /** Todo lo que ha devuelto un estudiante, para Mis inscripciones. */
  listByStudent(studentId: string) {
    return this.tenants
      .forCurrentTenant()
      .campaignDocumentSubmission.findMany({ where: { studentId } });
  }

  /** Cuántos estudiantes han devuelto el documento de la campaña. */
  countSubmissions(campaignId: string): Promise<number> {
    return this.tenants
      .forCurrentTenant()
      .campaignDocumentSubmission.count({ where: { campaignId } });
  }

  /** Guarda el documento de la campaña, o lo quita con `null`. */
  async saveDocument(id: string, document: StoredDocument | null): Promise<void> {
    await this.tenants.forCurrentTenant().campaign.update({
      where: { id },
      data: { document: document ?? Prisma.DbNull },
      select: { id: true },
    });
  }

  /** Una página de inscritos con lo que devolvieron, por apellido. */
  async listStudents(
    campaignId: string,
    { status, page, pageSize }: { status?: CampaignDocumentFilter; page: number; pageSize: number },
  ) {
    const db = this.tenants.forCurrentTenant();
    const where = enrolledWhere(campaignId, status);
    const [students, total] = await Promise.all([
      db.student.findMany({
        where,
        select: {
          id: true,
          firstNames: true,
          lastNames: true,
          gradeCode: true,
          groupName: true,
          campaignDocuments: { where: { campaignId } },
        },
        orderBy: [{ lastNames: 'asc' }, { firstNames: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.student.count({ where }),
    ]);
    return { students, total };
  }

  /** Cuántos inscritos hay en cada estado. */
  async countByStatus(campaignId: string) {
    const db = this.tenants.forCurrentTenant();
    const count = (status: CampaignDocumentFilter) =>
      db.student.count({ where: enrolledWhere(campaignId, status) });
    const [pending, inReview, approved, returned] = await Promise.all([
      count('PENDING'),
      count('IN_REVIEW'),
      count('APPROVED'),
      count('RETURNED'),
    ]);
    return { pending, inReview, approved, returned };
  }

  /** Lo que devolvió un estudiante, con su cuenta para avisarle. */
  findSubmission(campaignId: string, studentId: string) {
    return this.tenants.forCurrentTenant().campaignDocumentSubmission.findUnique({
      where: { campaignId_studentId: { campaignId, studentId } },
      include: { student: { select: { userId: true } } },
    });
  }

  /**
   * Guarda lo que subió el estudiante.
   * @returns `false` si otra petición se adelantó y ya no se puede subir.
   */
  async saveSubmission(campaignId: string, studentId: string, fileKey: string): Promise<boolean> {
    const db = this.tenants.forCurrentTenant().campaignDocumentSubmission;
    const data = {
      fileKey,
      status: CampaignDocumentStatus.IN_REVIEW,
      returnReason: null,
      submittedAt: new Date(),
      reviewedAt: null,
      reviewedByUserId: null,
    };
    // Las dos operaciones son condicionales: con dos clics seguidos solo entra uno.
    const replaced = await db.updateMany({
      where: { campaignId, studentId, status: CampaignDocumentStatus.RETURNED },
      data,
    });
    if (replaced.count > 0) return true;
    const created = await db.createMany({
      data: { campaignId, studentId, ...data },
      skipDuplicates: true,
    });
    return created.count > 0;
  }

  /**
   * Guarda la revisión solo si el archivo sigue siendo el que se vio.
   * @returns `false` si cambió mientras tanto.
   */
  async saveReview(
    row: { id: string; status: CampaignDocumentStatus; submittedAt: Date },
    review: {
      status: CampaignDocumentStatus;
      returnReason: string | null;
      reviewedByUserId: string;
    },
  ): Promise<boolean> {
    const { count } = await this.tenants.forCurrentTenant().campaignDocumentSubmission.updateMany({
      where: { id: row.id, status: row.status, submittedAt: row.submittedAt },
      data: { ...review, reviewedAt: new Date() },
    });
    return count > 0;
  }

  /** Archivos de un colegio que siguen guardados, con los plazos de su campaña. */
  listStoredFiles(schemaName: string) {
    return this.tenants.forSchema(schemaName).campaignDocumentSubmission.findMany({
      where: { fileKey: { not: null } },
      select: {
        id: true,
        fileKey: true,
        campaign: { select: { endsAt: true, document: true } },
      },
    });
  }

  /** Marca que el archivo ya no existe. La fila queda, con quién revisó y cuándo. */
  async clearFileKey(schemaName: string, id: string, fileKey: string): Promise<void> {
    await this.tenants.forSchema(schemaName).campaignDocumentSubmission.updateMany({
      where: { id, fileKey },
      data: { fileKey: null },
    });
  }
}
