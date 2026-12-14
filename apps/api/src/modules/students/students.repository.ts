import { Injectable } from '@nestjs/common';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import type { StudentSummary } from './students.types';

/** Campos que salen de la base; nada más (datos de menores). */
const SUMMARY_SELECT = {
  id: true,
  firstNames: true,
  lastNames: true,
  gradeCode: true,
  status: true,
} as const;

/**
 * Estudiantes del colegio de la petición. Siempre usa `forCurrentTenant()`:
 * el colegio sale de la membresía del usuario (RequestContext), nunca de algo
 * que mande el cliente. Por eso aquí no hay ningún parámetro `tenantId`.
 */
@Injectable()
export class StudentsRepository {
  constructor(private readonly tenants: TenantPrismaFactory) {}

  /**
   * Una página de estudiantes, ordenada por apellidos y nombres.
   * @param skip cuántos saltar.
   * @param take cuántos traer.
   */
  async findPage(skip: number, take: number): Promise<{ items: StudentSummary[]; total: number }> {
    const db = this.tenants.forCurrentTenant();
    const [items, total] = await Promise.all([
      db.student.findMany({
        select: SUMMARY_SELECT,
        orderBy: [{ lastNames: 'asc' }, { firstNames: 'asc' }, { id: 'asc' }],
        skip,
        take,
      }),
      db.student.count(),
    ]);
    return { items, total };
  }

  /** Busca el usuario vinculado al estudiante en el colegio actual. */
  async findUserId(id: string): Promise<string | null> {
    const student = await this.tenants.forCurrentTenant().student.findUnique({
      where: { id },
      select: { userId: true },
    });
    return student?.userId ?? null;
  }

  /** Busca el perfil por usuario en el colegio de la petición. */
  findProfileByUserId(userId: string) {
    return this.tenants.forCurrentTenant().student.findUnique({
      where: { userId },
      select: {
        ...SUMMARY_SELECT,
        documentTypeCode: true,
        documentNumber: true,
        birthDate: true,
        genderCode: true,
        email: true,
        phone: true,
        address: true,
        localityId: true,
        neighborhoodId: true,
        groupName: true,
        readyToGraduate: true,
        graduatedAt: true,
        dataUpdatedAt: true,
      },
    });
  }

  /** Busca un estudiante por id dentro del colegio actual; null si no está ahí. */
  findById(id: string): Promise<StudentSummary | null> {
    return this.tenants.forCurrentTenant().student.findUnique({
      where: { id },
      select: SUMMARY_SELECT,
    });
  }
}
