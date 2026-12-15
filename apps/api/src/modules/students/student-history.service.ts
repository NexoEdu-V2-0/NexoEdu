import { Injectable } from '@nestjs/common';
import type { ChangeSource, FieldChange } from '@nexoedu/shared';
import type { Prisma } from '../../generated/tenant/client';
import { StudentHistoryRepository } from './student-history.repository';
import { diffStudent } from './student-history.rules';

/** Guarda el historial de cambios de los datos de un estudiante (HU-32). */
@Injectable()
export class StudentHistoryService {
  constructor(private readonly repository: StudentHistoryRepository) {}

  /**
   * Registra los campos que cambiaron entre `before` y `after`.
   *
   * Hay que llamarlo dentro de la misma transacción que modifica al estudiante
   * (edición del admin, perfil, campaña o carga): así el cambio y su historial
   * se guardan juntos o no se guarda nada.
   *
   * `students.data_updated_at` solo se mueve si hubo cambios reales; si no cambió
   * nada, no se escribe nada. Ojo: la campaña de HU-44 marca su propia fecha cuando
   * el estudiante confirma que sus datos siguen igual.
   *
   * @param tx Transacción abierta con el cliente del colegio.
   * @param studentId Estudiante que se modificó.
   * @param before Estudiante antes del cambio.
   * @param after Estudiante después del cambio.
   * @param fields Campos que se comparan (los demás no se auditan).
   * @param source Origen del cambio.
   * @param changedByUserId Usuario que lo hizo, o null si lo hizo el sistema.
   * @returns Los cambios registrados; [] si no hubo ninguno.
   * @throws Si la base rechaza la escritura.
   */
  async recordChanges<T extends object>(
    tx: Prisma.TransactionClient,
    studentId: string,
    before: T,
    after: T,
    fields: readonly (keyof T & string)[],
    source: ChangeSource,
    changedByUserId: string | null,
  ): Promise<FieldChange[]> {
    const changes = diffStudent(before, after, fields);
    if (changes.length === 0) return [];

    // La misma fecha para todas las filas y para data_updated_at: es un solo cambio.
    const changedAt = new Date();
    await this.repository.insertChanges(
      tx,
      changes.map((change) => ({
        studentId,
        field: change.field,
        oldValue: change.oldValue,
        newValue: change.newValue,
        changedByUserId,
        source,
        changedAt,
      })),
    );
    await this.repository.touchDataUpdatedAt(tx, studentId, changedAt);
    return changes;
  }
}
