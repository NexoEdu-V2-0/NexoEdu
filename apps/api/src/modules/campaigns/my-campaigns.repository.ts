import { Injectable } from '@nestjs/common';
import { EnrollmentStatus, type CampaignOrigin, type FieldChange } from '@nexoedu/shared';
import type { Prisma } from '../../generated/tenant/client';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import type { CampaignStudentData } from './my-campaigns.rules';

/** Estudiante de la sesión con los datos que una campaña puede cambiar. */
export interface CampaignStudentRow extends CampaignStudentData {
  id: string;
}

/** Campaña de la inscripción: su origen y su id. */
interface CampaignKey {
  origin: CampaignOrigin;
  id: string;
}

const STUDENT_SELECT = {
  id: true,
  email: true,
  phone: true,
  address: true,
  localityId: true,
  neighborhoodId: true,
  occupationStatus: true,
  studyPlace: true,
  studySince: true,
  workPlace: true,
  workSince: true,
} as const;

/** Persistencia de Mis campañas: inscripción y actualización de datos (HU-44). */
@Injectable()
export class MyCampaignsRepository {
  constructor(
    private readonly tenants: TenantPrismaFactory,
    private readonly core: CorePrismaService,
  ) {}

  /**
   * Estudiante del colegio de la petición que corresponde a la cuenta.
   * @returns la fila, o `null` si la cuenta no tiene perfil en este colegio.
   */
  findStudentByUserId(userId: string): Promise<CampaignStudentRow | null> {
    return this.tenants.forCurrentTenant().student.findUnique({
      where: { userId },
      select: STUDENT_SELECT,
    });
  }

  /**
   * Inscripciones del estudiante con su campaña, la más reciente primero. Las
   * distritales viven en `public`, así que se buscan aparte y se unen aquí.
   */
  async listEnrollments(studentId: string) {
    const db = this.tenants.forCurrentTenant();
    const enrollments = await db.campaignEnrollment.findMany({
      where: { studentId },
      orderBy: [{ enrolledAt: 'desc' }, { id: 'asc' }],
    });
    const idsOf = (origin: CampaignOrigin) =>
      enrollments.filter((e) => e.campaignOrigin === origin).map((e) => e.campaignId);
    const [institutional, district] = await Promise.all([
      db.campaign.findMany({ where: { id: { in: idsOf('INSTITUTIONAL') } } }),
      this.core.districtCampaign.findMany({ where: { id: { in: idsOf('DISTRICT') } } }),
    ]);
    const campaigns = new Map<string, (typeof institutional | typeof district)[number]>([
      ...institutional.map((c) => [`INSTITUTIONAL:${c.id}`, c] as const),
      ...district.map((c) => [`DISTRICT:${c.id}`, c] as const),
    ]);
    return enrollments.flatMap((enrollment) => {
      const campaign = campaigns.get(`${enrollment.campaignOrigin}:${enrollment.campaignId}`);
      return campaign ? [{ enrollment, campaign }] : [];
    });
  }

  /**
   * Inscribe al estudiante. Si ya estaba inscrito (dos clics seguidos, por
   * ejemplo) no cambia nada: el índice único hace de candado.
   */
  async enroll(studentId: string, campaign: CampaignKey): Promise<void> {
    await this.tenants.forCurrentTenant().campaignEnrollment.upsert({
      where: {
        studentId_campaignOrigin_campaignId: {
          studentId,
          campaignOrigin: campaign.origin,
          campaignId: campaign.id,
        },
      },
      create: {
        studentId,
        campaignOrigin: campaign.origin,
        campaignId: campaign.id,
        status: EnrollmentStatus.ENROLLED,
      },
      update: {},
    });
  }

  /**
   * Guarda los datos de la campaña, todo en una transacción: el estudiante, su
   * historial, la fecha de vigencia y la inscripción en `UPDATED`.
   * @param studentId Estudiante de la sesión.
   * @param campaign Campaña en la que actualiza.
   * @param data Datos como deben quedar.
   * @param recordHistory Guarda el historial dentro de la misma transacción.
   * @returns los cambios del historial y si la inscripción acaba de pasar a `UPDATED`.
   */
  saveCampaignData(
    studentId: string,
    campaign: CampaignKey,
    data: CampaignStudentData,
    recordHistory: (tx: Prisma.TransactionClient) => Promise<FieldChange[]>,
  ): Promise<{ changes: FieldChange[]; completed: boolean }> {
    return this.tenants.forCurrentTenant().$transaction(async (tx) => {
      await tx.student.update({ where: { id: studentId }, data, select: { id: true } });
      const changes = await recordHistory(tx);
      // Confirmar que los datos siguen iguales también cuenta como actualizar,
      // por eso movemos la fecha aunque recordChanges no haya encontrado cambios.
      await tx.student.update({
        where: { id: studentId },
        data: { dataUpdatedAt: new Date() },
        select: { id: true },
      });
      const where = {
        studentId_campaignOrigin_campaignId: {
          studentId,
          campaignOrigin: campaign.origin,
          campaignId: campaign.id,
        },
      };
      // La actualización del estudiante mantiene bloqueada su fila hasta el
      // commit. Otro PUT del mismo estudiante verá la inscripción ya actualizada.
      const previous = await tx.campaignEnrollment.findUnique({
        where,
        select: { status: true },
      });
      await tx.campaignEnrollment.upsert({
        where,
        create: {
          studentId,
          campaignOrigin: campaign.origin,
          campaignId: campaign.id,
          status: EnrollmentStatus.UPDATED,
        },
        update: { status: EnrollmentStatus.UPDATED },
      });
      return { changes, completed: previous?.status !== EnrollmentStatus.UPDATED };
    });
  }
}
