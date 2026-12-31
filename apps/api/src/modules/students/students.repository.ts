import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { CreateStudentRequest, StudentStatus } from '@nexoedu/shared';
import { Prisma } from '../../generated/tenant/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import { GRADUATION_GRADE } from './graduate.rules';
import type { OccupationData } from './occupation.rules';
import { AccountAlreadyActiveError, PublicIdentityWriter } from './public-identity.writer';
import type { ReleasedDocument } from './student-reenrollment.rules';
import { StudentReenrollmentWriter } from './student-reenrollment.writer';
import type { UpdatedAtRange } from './students-list.rules';
import type { PersonalData } from './student-personal.rules';
import type { AcademicData } from './student-update.rules';

/**
 * Campos de la lista. Sin correo, teléfono ni nacimiento (datos de menores).
 * `userId` no se publica: solo sirve para saber si la cuenta falta por activar.
 */
const LIST_SELECT = {
  id: true,
  userId: true,
  documentTypeCode: true,
  documentNumber: true,
  firstNames: true,
  lastNames: true,
  gradeCode: true,
  groupName: true,
  status: true,
  dataUpdatedAt: true,
} as const;

const DETAIL_SELECT = {
  id: true,
  userId: true,
  firstNames: true,
  lastNames: true,
  gradeCode: true,
  status: true,
  withdrawnAt: true,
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
  occupationStatus: true,
  studyPlace: true,
  studySince: true,
  workPlace: true,
  workSince: true,
} as const;

export type StudentDetailRow = Prisma.StudentGetPayload<{ select: typeof DETAIL_SELECT }>;
export type StudentListRow = Prisma.StudentGetPayload<{ select: typeof LIST_SELECT }>;

// El historial son dos consultas por estudiante: con 500 no caben en los 5 s
// que Prisma da por defecto a una transacción.
const GRADUATE_TRANSACTION_TIMEOUT_MS = 60_000;

/** Filtros de la lista, ya traducidos por el servicio. */
export interface StudentListFilter {
  search?: string;
  grade?: string;
  statuses: StudentStatus[];
  updatedAt?: UpdatedAtRange;
  /**
   * Cuentas sin activar del colegio. Con `include` se listan solo esas; sin él,
   * todas las demás.
   */
  pendingActivation?: { userIds: string[]; include: boolean };
}

/** Convierte los filtros en el `where` de Prisma; todos se combinan con AND. */
function toListWhere(filter: StudentListFilter): Prisma.StudentWhereInput {
  const conditions: Prisma.StudentWhereInput[] = [{ status: { in: filter.statuses } }];
  if (filter.grade) conditions.push({ gradeCode: filter.grade });
  if (filter.search) {
    // Sin pg_trgm ni unaccent: "Jose" no encuentra "José" (deuda anotada en DEBT.md).
    const contains = { contains: filter.search, mode: 'insensitive' } as const;
    conditions.push({
      OR: [{ firstNames: contains }, { lastNames: contains }, { documentNumber: contains }],
    });
  }
  if (filter.updatedAt) {
    const { gte, lt, includeNull } = filter.updatedAt;
    const range: Prisma.StudentWhereInput = { dataUpdatedAt: { gte, lt } };
    conditions.push(includeNull ? { OR: [range, { dataUpdatedAt: null }] } : range);
  }
  if (filter.pendingActivation) {
    const { userIds, include } = filter.pendingActivation;
    conditions.push({ userId: include ? { in: userIds } : { notIn: userIds } });
  }
  return { AND: conditions };
}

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
    // Dos colegios matricularon a la vez a un retirado: el documento ya quedó en el otro.
    case 'tenant_memberships_user_id_active_key':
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
    private readonly reenrollment: StudentReenrollmentWriter,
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
   * Matricula de nuevo a un estudiante ya retirado, con su mismo usuario.
   * @param input Datos del alta.
   * @param taken Cuenta retirada a la que pertenece el documento.
   * @param changedByUserId Administrador que lo matricula.
   * @returns El estudiante, o el campo que chocó: el correo es de otra cuenta, o
   *   otro colegio lo matriculó al mismo tiempo (`documentNumber`).
   */
  async reenroll(input: CreateStudentRequest, taken: ReleasedDocument, changedByUserId: string) {
    try {
      return await this.tenants.forCurrentTenant().$transaction(async (tx) => {
        const id = await this.reenrollment.reenroll(tx, {
          data: input,
          taken,
          source: 'ADMIN_EDIT',
          changedByUserId,
        });
        const student = await tx.student.findUniqueOrThrow({
          where: { id },
          select: DETAIL_SELECT,
        });
        return { student };
      });
    } catch (error) {
      const conflict = duplicateField(error);
      if (conflict) return { conflict };
      throw error;
    }
  }

  /**
   * Una página de estudiantes filtrada: activos primero, egresados al final y
   * dentro de cada grupo por apellidos y nombres.
   * @param filter filtros ya validados.
   * @param skip cuántos saltar.
   * @param take cuántos traer.
   */
  async findPage(
    filter: StudentListFilter,
    skip: number,
    take: number,
  ): Promise<{ items: StudentListRow[]; total: number }> {
    const db = this.tenants.forCurrentTenant();
    const where = toListWhere(filter);
    const [items, total] = await Promise.all([
      db.student.findMany({
        where,
        select: LIST_SELECT,
        // Ojo: ordenar por status no es alfabético. Postgres ordena un enum en el
        // orden en que se declaró (ACTIVE, ALUMNI, INACTIVE), y eso deja a los
        // egresados después de los activos en una sola consulta. Si alguien cambia
        // el orden del enum en el schema, se rompe este orden. El id desempata
        // para que la paginación sea estable.
        orderBy: [{ status: 'asc' }, { lastNames: 'asc' }, { firstNames: 'asc' }, { id: 'asc' }],
        skip,
        take,
      }),
      db.student.count({ where }),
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

  /**
   * Guarda los datos académicos y, en la misma transacción, lo que haga `recordHistory`.
   * Si cualquiera de los dos falla, no se guarda nada.
   * @param id Estudiante del colegio actual (quien llama ya comprobó que existe).
   * @param data Datos académicos como deben quedar.
   * @param recordHistory Escribe el historial con la misma transacción.
   * @returns El detalle ya actualizado.
   */
  updateAcademic(
    id: string,
    data: AcademicData,
    recordHistory: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ): Promise<StudentDetailRow> {
    return this.tenants.forCurrentTenant().$transaction(async (tx) => {
      await tx.student.update({ where: { id }, data, select: { id: true } });
      await recordHistory(tx);
      // Leemos al final porque el historial mueve data_updated_at.
      return tx.student.findUniqueOrThrow({ where: { id }, select: DETAIL_SELECT });
    });
  }

  /**
   * Guarda los datos personales y, en la misma transacción, la cuenta en public y
   * lo que haga `recordHistory`. Si algo falla, no se guarda nada (ADR 0008).
   * @param student Estudiante del colegio actual y su cuenta.
   * @param data Datos personales como deben quedar.
   * @param changed Qué parte de la cuenta en public cambia.
   * @param recordHistory Escribe el historial con la misma transacción.
   * @returns El detalle actualizado o el motivo del choque: el campo repetido, o
   *   `emailLocked` si el estudiante activó su cuenta mientras tanto.
   */
  async updatePersonal(
    student: { id: string; userId: string },
    data: PersonalData,
    changed: { document: boolean; email: boolean },
    recordHistory: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ) {
    const { id, userId } = student;
    try {
      return await this.tenants.forCurrentTenant().$transaction(async (tx) => {
        if (changed.document) await this.identities.updateStudentDocument(tx, userId, data);
        if (changed.email) await this.identities.updatePendingEmail(tx, userId, data.email);
        await tx.student.update({ where: { id }, data, select: { id: true } });
        await recordHistory(tx);
        // Leemos al final porque el historial mueve data_updated_at.
        const updated = await tx.student.findUniqueOrThrow({
          where: { id },
          select: DETAIL_SELECT,
        });
        return { student: updated };
      });
    } catch (error) {
      if (error instanceof AccountAlreadyActiveError) return { conflict: 'emailLocked' as const };
      const conflict = duplicateField(error);
      if (conflict) return { conflict };
      throw error;
    }
  }

  /**
   * Guarda la ocupación y, en la misma transacción, lo que haga `recordHistory`.
   * Si cualquiera de los dos falla, no se guarda nada.
   * @param id Estudiante del colegio actual (quien llama ya comprobó que existe).
   * @param data Ocupación como debe quedar.
   * @param recordHistory Escribe el historial con la misma transacción.
   * @returns El detalle ya actualizado.
   */
  updateOccupation(
    id: string,
    data: OccupationData,
    recordHistory: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ): Promise<StudentDetailRow> {
    return this.tenants.forCurrentTenant().$transaction(async (tx) => {
      await tx.student.update({ where: { id }, data, select: { id: true } });
      await recordHistory(tx);
      // Leemos al final porque el historial mueve data_updated_at.
      return tx.student.findUniqueOrThrow({ where: { id }, select: DETAIL_SELECT });
    });
  }

  /**
   * Trae de los ids pedidos lo necesario para decidir quién se gradúa. Como el
   * cliente es del schema del colegio, un id de otro colegio simplemente no aparece.
   * @param ids Estudiantes pedidos.
   */
  findForGraduation(ids: string[]) {
    return this.tenants.forCurrentTenant().student.findMany({
      where: { id: { in: ids } },
      select: { id: true, status: true, gradeCode: true, readyToGraduate: true },
    });
  }

  /**
   * Pasa a egresados a los estudiantes y, en la misma transacción, lo que haga
   * `recordHistory`. Si cualquiera de los dos falla, no se guarda nada.
   * @param ids Estudiantes que se gradúan.
   * @param graduatedAt Fecha de graduación.
   * @param recordHistory Escribe el historial con la misma transacción. Recibe
   *   cuántas filas se actualizaron: si lanza un error, se deshace todo.
   * @returns Cuántos quedaron como egresados.
   */
  graduate(
    ids: string[],
    graduatedAt: Date,
    recordHistory: (tx: Prisma.TransactionClient, graduated: number) => Promise<unknown>,
  ): Promise<number> {
    return this.tenants.forCurrentTenant().$transaction(
      async (tx) => {
        const { count } = await tx.student.updateMany({
          // Repetimos las reglas en el where por si otro admin cambió al estudiante
          // entre la lectura y esta escritura (lo desactivó, le cambió el grado…).
          where: {
            id: { in: ids },
            status: 'ACTIVE',
            gradeCode: GRADUATION_GRADE,
            readyToGraduate: true,
          },
          data: { status: 'ALUMNI', graduatedAt },
        });
        await recordHistory(tx, count);
        return count;
      },
      { timeout: GRADUATE_TRANSACTION_TIMEOUT_MS },
    );
  }

  /** Busca un estudiante por id dentro del colegio actual; null si no está ahí. */
  findById(id: string): Promise<StudentDetailRow | null> {
    return this.tenants.forCurrentTenant().student.findUnique({
      where: { id },
      select: DETAIL_SELECT,
    });
  }
}
