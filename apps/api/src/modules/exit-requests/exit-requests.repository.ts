import { Injectable } from '@nestjs/common';
import type { ExitRequestKind, ExitRequestStatus } from '@nexoedu/shared';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import { Prisma } from '../../generated/tenant/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';

/** Transacción abierta con el cliente del colegio. */
export type ExitRequestTransaction = Prisma.TransactionClient;

const STUDENT_SELECT = {
  id: true,
  firstNames: true,
  lastNames: true,
  documentTypeCode: true,
  documentNumber: true,
  gradeCode: true,
  groupName: true,
} as const;

const WITH_STUDENT = { student: { select: STUDENT_SELECT } } as const;

export type ExitRequestRow = Prisma.ExitRequestGetPayload<object>;
export type ExitRequestWithStudentRow = Prisma.ExitRequestGetPayload<{
  include: typeof WITH_STUDENT;
}>;

/** Cómo se cierra una solicitud pendiente. */
export interface CloseExitRequestData {
  status: Exclude<ExitRequestStatus, 'PENDING'>;
  closedByUserId: string;
  closedAt: Date;
  decisionNote?: string;
}

/** Solicitudes de traslado o retiro del colegio de la sesión. */
@Injectable()
export class ExitRequestsRepository {
  constructor(
    private readonly tenants: TenantPrismaFactory,
    private readonly core: CorePrismaService,
  ) {}

  /** Corre `work` en una sola transacción del colegio. */
  transaction<T>(work: (tx: ExitRequestTransaction) => Promise<T>): Promise<T> {
    return this.tenants.forCurrentTenant().$transaction(work);
  }

  /** El estudiante de la sesión con sus solicitudes, de la más reciente a la más antigua. */
  findOwn(userId: string) {
    return this.tenants.forCurrentTenant().student.findUnique({
      where: { userId },
      select: {
        id: true,
        status: true,
        birthDate: true,
        withdrawnAt: true,
        exitRequests: { orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] },
      },
    });
  }

  /** Datos de un estudiante del colegio para decidir si se puede retirar. */
  findStudent(id: string) {
    return this.tenants.forCurrentTenant().student.findUnique({
      where: { id },
      select: { id: true, userId: true, status: true, withdrawnAt: true },
    });
  }

  /** Indica si el estudiante tiene una solicitud sin responder. */
  async hasPending(studentId: string): Promise<boolean> {
    const count = await this.tenants
      .forCurrentTenant()
      .exitRequest.count({ where: { studentId, status: 'PENDING' } });
    return count > 0;
  }

  /**
   * Guarda una solicitud pendiente.
   * @returns La solicitud, o `null` si ya había otra pendiente (índice único).
   */
  async createPending(
    data: Omit<Prisma.ExitRequestUncheckedCreateInput, 'status' | 'requestedBy'>,
  ): Promise<ExitRequestRow | null> {
    try {
      return await this.tenants
        .forCurrentTenant()
        .exitRequest.create({ data: { ...data, requestedBy: 'STUDENT', status: 'PENDING' } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return null;
      }
      throw error;
    }
  }

  /** Deja constancia de un retiro que hizo el colegio directamente. */
  createDirect(
    tx: ExitRequestTransaction,
    data: { studentId: string; kind: ExitRequestKind; reason: string; closedByUserId: string },
    now: Date,
  ): Promise<ExitRequestRow> {
    return tx.exitRequest.create({
      data: { ...data, requestedBy: 'ADMIN', status: 'ACCEPTED', closedAt: now, createdAt: now },
    });
  }

  /** Una solicitud del colegio con su estudiante; null si no está aquí. */
  findById(id: string) {
    return this.tenants.forCurrentTenant().exitRequest.findUnique({
      where: { id },
      include: { student: { select: { ...STUDENT_SELECT, userId: true } } },
    });
  }

  /**
   * Una página de solicitudes: las pendientes primero y luego las más recientes.
   * @param status Filtro opcional por estado.
   */
  async findPage(status: ExitRequestStatus | undefined, skip: number, take: number) {
    const db = this.tenants.forCurrentTenant();
    const where = { status };
    const [items, total] = await Promise.all([
      db.exitRequest.findMany({
        where,
        include: WITH_STUDENT,
        // Postgres ordena un enum como se declaró, y PENDING es el primero.
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
        skip,
        take,
      }),
      db.exitRequest.count({ where }),
    ]);
    return { items, total };
  }

  /**
   * Cierra una solicitud solo si sigue pendiente, para que dos respuestas a la
   * vez no se pisen.
   * @param tx Transacción, si el cierre va junto con otros cambios.
   * @param where Id de la solicitud y, si la cancela el estudiante, el suyo.
   * @returns false si ya no estaba pendiente o no existe.
   */
  async close(
    where: { id: string; studentId?: string },
    data: CloseExitRequestData,
    tx?: ExitRequestTransaction,
  ): Promise<boolean> {
    const db = tx ?? this.tenants.forCurrentTenant();
    const { count } = await db.exitRequest.updateMany({
      where: { ...where, status: 'PENDING' },
      data,
    });
    return count > 0;
  }

  /**
   * Marca al estudiante como retirado, si todavía se puede.
   * @returns false si mientras tanto se graduó o ya lo habían retirado.
   */
  async markWithdrawn(tx: ExitRequestTransaction, studentId: string, now: Date): Promise<boolean> {
    const { count } = await tx.student.updateMany({
      where: { id: studentId, withdrawnAt: null, status: { not: 'ALUMNI' } },
      data: { status: 'INACTIVE', withdrawnAt: now },
    });
    return count > 0;
  }

  /** Administradores activos del colegio, para avisarles de una solicitud nueva. */
  async findAdminUserIds(tenantId: string): Promise<string[]> {
    const memberships = await this.core.tenantMembership.findMany({
      where: {
        tenantId,
        role: 'INSTITUTION_ADMIN',
        status: 'ACTIVE',
        user: { status: 'ACTIVE' },
      },
      select: { userId: true },
    });
    return memberships.map(({ userId }) => userId);
  }
}
