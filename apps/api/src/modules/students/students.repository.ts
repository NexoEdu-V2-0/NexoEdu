import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { CreateStudentRequest } from '@nexoedu/shared';
import { Prisma } from '../../generated/tenant/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import { PublicIdentityWriter } from './public-identity.writer';
import type { StudentSummary } from './students.types';

/** Campos que salen de la base; nada más (datos de menores). */
const SUMMARY_SELECT = {
  id: true,
  firstNames: true,
  lastNames: true,
  gradeCode: true,
  status: true,
} as const;

const DETAIL_SELECT = {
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
} as const;

export type StudentDetailRow = Prisma.StudentGetPayload<{ select: typeof DETAIL_SELECT }>;

function duplicateField(error: unknown): 'documentNumber' | 'email' | undefined {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return;

  // Prisma envuelve el índice de PostgreSQL tanto para SQL crudo como para create().
  const driver = error.meta?.driverAdapterError as
    { cause?: { kind?: string; constraint?: { index?: string } } } | undefined;
  if (driver?.cause?.kind !== 'UniqueConstraintViolation') return;
  switch (driver.cause.constraint?.index) {
    case 'users_email_key':
      return 'email';
    case 'student_profiles_document_number_key':
    case 'students_document_number_key':
      return 'documentNumber';
  }
}

/**
 * Estudiantes del colegio de la petición. Siempre usa `forCurrentTenant()`:
 * el colegio sale de la membresía del usuario (RequestContext), nunca de algo
 * que mande el cliente. Por eso aquí no hay ningún parámetro `tenantId`.
 */
@Injectable()
export class StudentsRepository {
  constructor(
    private readonly tenants: TenantPrismaFactory,
    private readonly identities: PublicIdentityWriter,
  ) {}

  /**
   * Crea la identidad y la fila del colegio en una sola transacción.
   * @returns El estudiante y el usuario, o el campo que chocó con un índice único.
   * @throws Los errores de persistencia ajenos a documento y correo duplicados.
   */
  async create(input: CreateStudentRequest) {
    const id = randomUUID();
    try {
      return await this.tenants.forCurrentTenant().$transaction(async (tx) => {
        const { userId } = await this.identities.createStudentIdentity(tx, {
          studentId: id,
          email: input.email,
          documentTypeCode: input.documentTypeCode,
          documentNumber: input.documentNumber,
        });
        const student = await tx.student.create({
          data: {
            ...input,
            id,
            userId,
            birthDate: new Date(input.birthDate),
            dataUpdatedAt: new Date(),
          },
          select: DETAIL_SELECT,
        });
        return { student, userId };
      });
    } catch (error) {
      const conflict = duplicateField(error);
      if (conflict) return { conflict };
      throw error;
    }
  }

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
      select: DETAIL_SELECT,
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
