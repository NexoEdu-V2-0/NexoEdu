import { Injectable } from '@nestjs/common';
import {
  CampaignScope,
  EnrollmentStatus,
  FollowUpState,
  type CampaignOrigin,
} from '@nexoedu/shared';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import type { Prisma as CorePrisma } from '../../generated/core/client';
import type { Prisma } from '../../generated/tenant/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import { studentWhere } from './eligibility.repository';
import type { StudentCriteriaFilter } from './eligibility.rules';

/** Campaña a la que pertenecen las inscripciones que se miran. */
export interface CampaignRef {
  origin: CampaignOrigin;
  id: string;
}

/** Qué estudiantes de un colegio se piden en el seguimiento. */
export interface FollowUpFilter {
  criteria: StudentCriteriaFilter;
  state?: FollowUpState;
  search?: string;
}

/** Colegio que entra en el seguimiento de una distrital. */
export interface FollowUpSchool {
  id: string;
  name: string;
  schemaName: string;
}

/** Estudiante con su inscripción en la campaña (si la tiene). */
export interface FollowUpStudentRow {
  id: string;
  firstNames: string;
  lastNames: string;
  gradeCode: string;
  groupName: string | null;
  campaignEnrollments: { status: EnrollmentStatus; enrolledAt: Date; updatedAt: Date }[];
}

/** Destinatarios del recordatorio y cuentas pendientes excluidas. */
export interface MissingRecipients {
  recipients: { userId: string; email: string; firstNames: string }[];
  skippedPendingActivation: number;
}

/** Lecturas del seguimiento de campañas (HU-47). */
@Injectable()
export class FollowUpRepository {
  constructor(
    private readonly tenants: TenantPrismaFactory,
    private readonly core: CorePrismaService,
  ) {}

  /**
   * Campaña institucional del colegio de la petición.
   * @returns la fila, o `null` si no existe en este colegio.
   */
  findInstitutional(id: string) {
    return this.tenants.forCurrentTenant().campaign.findUnique({ where: { id } });
  }

  /** Campaña distrital por id, o `null`. */
  findDistrict(id: string) {
    return this.core.districtCampaign.findUnique({ where: { id } });
  }

  /** Nombre del colegio, para la columna del Excel de una institucional. */
  async findSchoolName(tenantId: string): Promise<string> {
    const tenant = await this.core.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true },
    });
    return tenant?.name ?? '';
  }

  /**
   * Colegios activos que entran en el alcance de una distrital, por nombre.
   * La localidad del colegio sale de su barrio (no hay `tenants.locality_id`).
   */
  listScopeSchools(scope: {
    scope: CampaignScope;
    scopeLocalityIds: number[];
    scopeTenantIds: string[];
  }): Promise<FollowUpSchool[]> {
    const where: CorePrisma.TenantWhereInput = { status: 'ACTIVE' };
    if (scope.scope === CampaignScope.LOCALITIES) {
      where.neighborhood = { localityId: { in: scope.scopeLocalityIds } };
    }
    if (scope.scope === CampaignScope.TENANTS) {
      where.id = { in: scope.scopeTenantIds };
    }
    return this.core.tenant.findMany({
      where,
      select: { id: true, name: true, schemaName: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  /**
   * Cuántos elegibles de un colegio están inscritos sin actualizar y cuántos ya actualizaron.
   * @param schemaName Schema del colegio.
   * @param campaign Campaña de las inscripciones.
   * @param criteria Criterios ya traducidos con `toStudentFilter`.
   */
  async countEnrollments(
    schemaName: string,
    campaign: CampaignRef,
    criteria: StudentCriteriaFilter,
  ) {
    const count = (state: FollowUpState) =>
      this.countStudents(schemaName, campaign, { criteria, state });
    const [enrolled, updated] = await Promise.all([
      count(FollowUpState.ENROLLED),
      count(FollowUpState.UPDATED),
    ]);
    return { enrolled, updated };
  }

  /** Cuántos estudiantes de un colegio cumplen el filtro completo (para paginar). */
  countStudents(
    schemaName: string,
    campaign: CampaignRef,
    filter: FollowUpFilter,
  ): Promise<number> {
    return this.tenants
      .forSchema(schemaName)
      .student.count({ where: followUpWhere(campaign, filter) });
  }

  /** Obtiene los destinatarios sin paginar y usa el correo de su cuenta de Core. */
  async listMissingRecipients(
    schemas: string[],
    campaign: CampaignRef,
    criteria: StudentCriteriaFilter,
  ): Promise<MissingRecipients> {
    const firstNames = new Map<string, string>();
    const where = followUpWhere(campaign, { criteria, state: FollowUpState.MISSING });
    for (const schema of schemas) {
      const students = await this.tenants.forSchema(schema).student.findMany({
        where,
        select: { userId: true, firstNames: true },
      });
      for (const student of students) firstNames.set(student.userId, student.firstNames);
    }

    const ids = [...firstNames.keys()];
    const recipients: MissingRecipients['recipients'] = [];
    let skippedPendingActivation = 0;
    for (let offset = 0; offset < ids.length; offset += 1_000) {
      const accounts = await this.core.user.findMany({
        where: {
          id: { in: ids.slice(offset, offset + 1_000) },
          status: { in: ['ACTIVE', 'PENDING_ACTIVATION'] },
        },
        select: { id: true, email: true, status: true },
      });
      for (const account of accounts) {
        if (account.status === 'PENDING_ACTIVATION') skippedPendingActivation++;
        else
          recipients.push({
            userId: account.id,
            email: account.email,
            firstNames: firstNames.get(account.id)!,
          });
      }
    }
    return { recipients, skippedPendingActivation };
  }

  /**
   * Estudiantes de un colegio con su inscripción, ordenados por apellidos.
   * @param skip Cuántos saltar.
   * @param take Cuántos traer; sin valor trae todos (para el Excel).
   */
  listStudents(
    schemaName: string,
    campaign: CampaignRef,
    filter: FollowUpFilter,
    skip = 0,
    take?: number,
  ): Promise<FollowUpStudentRow[]> {
    return this.tenants.forSchema(schemaName).student.findMany({
      where: followUpWhere(campaign, filter),
      select: {
        id: true,
        firstNames: true,
        lastNames: true,
        gradeCode: true,
        groupName: true,
        campaignEnrollments: {
          where: { campaignOrigin: campaign.origin, campaignId: campaign.id },
          select: { status: true, enrolledAt: true, updatedAt: true },
        },
      },
      orderBy: [{ lastNames: 'asc' }, { firstNames: 'asc' }, { id: 'asc' }],
      skip,
      take,
    });
  }
}

/** Criterios de la campaña + estado de la inscripción + búsqueda por nombre. */
function followUpWhere(campaign: CampaignRef, filter: FollowUpFilter): Prisma.StudentWhereInput {
  const conditions: Prisma.StudentWhereInput[] = [studentWhere(filter.criteria)];
  const enrollment = { campaignOrigin: campaign.origin, campaignId: campaign.id };
  if (filter.state === FollowUpState.UPDATED) {
    conditions.push({
      campaignEnrollments: { some: { ...enrollment, status: EnrollmentStatus.UPDATED } },
    });
  }
  if (filter.state === FollowUpState.ENROLLED) {
    conditions.push({
      campaignEnrollments: { some: { ...enrollment, status: EnrollmentStatus.ENROLLED } },
    });
  }
  // "Faltan" son todos los que no han actualizado, estén inscritos o no.
  if (filter.state === FollowUpState.MISSING) {
    conditions.push({
      campaignEnrollments: { none: { ...enrollment, status: EnrollmentStatus.UPDATED } },
    });
  }
  if (filter.search) {
    const contains = { contains: filter.search, mode: 'insensitive' as const };
    conditions.push({ OR: [{ firstNames: contains }, { lastNames: contains }] });
  }
  return { AND: conditions };
}
