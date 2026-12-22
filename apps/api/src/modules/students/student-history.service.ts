import { Injectable } from '@nestjs/common';
import type {
  ChangeHistoryItem,
  ChangeSource,
  FieldChange,
  PageResult,
  StudentHistoryQuery,
} from '@nexoedu/shared';
import { toDisplayName } from '../../core/auth/session.rules';
import type { Prisma } from '../../generated/tenant/client';
import { StudentHistoryRepository } from './student-history.repository';
import { diffStudent } from './student-history.rules';
import { StudentIdentityService } from './student-identity.service';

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

/** Guarda y consulta el historial de cambios de los datos de un estudiante (HU-32). */
@Injectable()
export class StudentHistoryService {
  constructor(
    private readonly repository: StudentHistoryRepository,
    private readonly identities: StudentIdentityService,
  ) {}

  /**
   * Historial de un estudiante, del cambio más reciente al más antiguo.
   *
   * No comprueba que el estudiante exista: quien llama debe hacerlo antes para
   * responder 404.
   *
   * @param studentId Estudiante del colegio del usuario.
   * @param query Página y tamaño; los valores por defecto (1 y 20) los pone el DTO.
   * @returns La página con el autor de cada cambio; `changedBy` es null si lo hizo el sistema.
   */
  async list(
    studentId: string,
    query: StudentHistoryQuery,
  ): Promise<PageResult<ChangeHistoryItem>> {
    const { page, pageSize } = query;
    const { rows, total } = await this.repository.findPage(
      studentId,
      (page - 1) * pageSize,
      pageSize,
    );
    const authorIds = [
      ...new Set(rows.flatMap((row) => (row.changedByUserId ? [row.changedByUserId] : []))),
    ];
    // El correo está en public y el nombre en el schema del colegio, así que son
    // dos consultas aparte, solo con los autores de esta página.
    const [emails, students] = await Promise.all([
      this.identities.findEmailsByUserIds(authorIds),
      this.repository.findStudentNamesByUserIds(authorIds),
    ]);
    const names = new Map(
      students.map((s) => [s.userId, toDisplayName(s.firstNames, s.lastNames)]),
    );

    const items = rows.map(({ changedByUserId, changedAt, ...row }) => {
      const email = changedByUserId ? emails.get(changedByUserId) : undefined;
      return {
        ...row,
        changedAt: changedAt.toISOString(),
        // Las cuentas no se borran, así que siempre debería haber correo. Si faltara,
        // preferimos no mostrar autor antes que inventar uno a medias.
        changedBy:
          changedByUserId && email
            ? { id: changedByUserId, displayName: names.get(changedByUserId) ?? null, email }
            : null,
      };
    });
    return { items, total, page, pageSize };
  }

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
