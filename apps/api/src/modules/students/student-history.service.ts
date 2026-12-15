import { Injectable } from '@nestjs/common';
import type { ChangeSource, FieldChange } from '@nexoedu/shared';
import type { Prisma } from '../../generated/tenant/client';
import { StudentHistoryRepository } from './student-history.repository';
import { diffStudent } from './student-history.rules';

/** Datos que necesita `StudentHistoryService.recordChanges`. */
export interface RecordChangesInput<T extends object> {
  /** Estudiante que se modificó. */
  studentId: string;
  /** Estudiante antes del cambio. */
  before: T;
  /** Estudiante después del cambio. */
  after: T;
  /** Campos que se comparan (los demás no se auditan). */
  fields: readonly (keyof T & string)[];
  /** Origen del cambio. */
  source: ChangeSource;
  /** Usuario que hizo el cambio, o null si lo hizo el sistema. */
  changedByUserId: string | null;
}

/** Guarda el historial de cambios de los datos de un estudiante (HU-32). */
@Injectable()
export class StudentHistoryService {
  constructor(private readonly repository: StudentHistoryRepository) {}

  /**
   * Registra los campos que cambiaron entre `input.before` y `input.after`.
   *
   * Hay que llamarlo dentro de la misma transacción que modifica al estudiante
   * (edición del admin, perfil, campaña o carga): así el cambio y su historial
   * se guardan juntos o no se guarda nada.
   *
   * `students.data_updated_at` solo se mueve si hubo cambios reales; si no cambió
   * nada, no se escribe nada. Ojo: quien necesite marcar la vigencia sin cambios
   * (la campaña de HU-44, cuando el estudiante confirma que sus datos siguen igual)
   * lo hace aparte, con su propio update en la misma transacción.
   *
   * @param tx Transacción abierta con el cliente del colegio.
   * @param input Estudiante, estados antes y después, campos a comparar, origen y autor.
   * @returns Los cambios registrados; [] si no hubo ninguno.
   * @throws Si la base rechaza la escritura.
   */
  async recordChanges<T extends object>(
    tx: Prisma.TransactionClient,
    input: RecordChangesInput<T>,
  ): Promise<FieldChange[]> {
    const { studentId, before, after, fields, source, changedByUserId } = input;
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
