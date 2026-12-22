import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/tenant/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';

/** Fila nueva del historial de cambios (sin id ni fecha por defecto: las pone quien llama o la base). */
export type ChangeHistoryRow = Prisma.DataChangeHistoryCreateManyInput;

/** Columnas del historial que se publican (el estudiante ya se sabe por la ruta). */
const HISTORY_SELECT = {
  id: true,
  field: true,
  oldValue: true,
  newValue: true,
  source: true,
  changedAt: true,
  changedByUserId: true,
} as const;

/** Fila del historial tal como se lee para mostrarla. */
export type ChangeHistoryRecord = Prisma.DataChangeHistoryGetPayload<{
  select: typeof HISTORY_SELECT;
}>;

/**
 * Acceso a `data_change_history` y a la marca de vigencia del estudiante.
 * Para escribir trabaja con la transacción de quien modifica al estudiante, así
 * el cambio y su historial se guardan juntos o no se guardan. Las lecturas van
 * siempre contra el colegio de la petición.
 */
@Injectable()
export class StudentHistoryRepository {
  constructor(private readonly tenants: TenantPrismaFactory) {}

  /**
   * Inserta las filas del historial. El historial solo se agrega, nunca se edita.
   * @param tx Transacción abierta con el cliente del colegio.
   * @param rows Una fila por campo cambiado.
   * @throws Si la base rechaza la escritura (por ejemplo, el estudiante no existe).
   */
  async insertChanges(tx: Prisma.TransactionClient, rows: ChangeHistoryRow[]): Promise<void> {
    await tx.dataChangeHistory.createMany({ data: rows });
  }

  /**
   * Marca la última vez que se actualizaron los datos del estudiante.
   * @param tx Transacción abierta con el cliente del colegio.
   * @param studentId Estudiante que cambió.
   * @param at Fecha del cambio.
   * @throws Si el estudiante no existe en el colegio.
   */
  async touchDataUpdatedAt(
    tx: Prisma.TransactionClient,
    studentId: string,
    at: Date,
  ): Promise<void> {
    await tx.student.update({ where: { id: studentId }, data: { dataUpdatedAt: at } });
  }

  /**
   * Una página del historial de un estudiante, del cambio más reciente al más antiguo.
   * @param studentId Estudiante del colegio actual.
   * @param skip Filas que se saltan.
   * @param take Tamaño de la página.
   * @returns Las filas de la página y el total de cambios del estudiante.
   */
  async findPage(
    studentId: string,
    skip: number,
    take: number,
  ): Promise<{ rows: ChangeHistoryRecord[]; total: number }> {
    const db = this.tenants.forCurrentTenant();
    const where = { studentId };
    const [rows, total] = await Promise.all([
      db.dataChangeHistory.findMany({
        where,
        select: HISTORY_SELECT,
        // Las filas de un mismo cambio comparten changedAt: sin desempatar por id
        // una fila podría repetirse o perderse al pasar de página.
        orderBy: [{ changedAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      db.dataChangeHistory.count({ where }),
    ]);
    return { rows, total };
  }

  /**
   * Nombres de las cuentas que son estudiantes del colegio actual.
   * @param userIds Cuentas que hicieron los cambios de una página.
   * @returns Solo las que son estudiantes; admins y superadmin no aparecen.
   */
  findStudentNamesByUserIds(
    userIds: string[],
  ): Promise<{ userId: string; firstNames: string; lastNames: string }[]> {
    return this.tenants.forCurrentTenant().student.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, firstNames: true, lastNames: true },
    });
  }
}
