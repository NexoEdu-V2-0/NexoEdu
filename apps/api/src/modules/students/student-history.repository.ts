import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/tenant/client';

/** Fila nueva del historial de cambios (sin id ni fecha por defecto: las pone quien llama o la base). */
export type ChangeHistoryRow = Prisma.DataChangeHistoryCreateManyInput;

/**
 * Acceso a `data_change_history` y a la marca de vigencia del estudiante.
 * Siempre trabaja con la transacción de quien modifica al estudiante, para que
 * el cambio y su historial se guarden juntos o no se guarden.
 */
@Injectable()
export class StudentHistoryRepository {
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
}
