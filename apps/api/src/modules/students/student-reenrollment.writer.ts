import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ChangeSource, CreateStudentRequest } from '@nexoedu/shared';
import { Prisma } from '../../generated/tenant/client';
import { PublicIdentityWriter } from './public-identity.writer';
import { StudentHistoryService } from './student-history.service';
import type { ReleasedDocument } from './student-reenrollment.rules';

/** Campos que quedan en el historial cuando un retirado vuelve al mismo colegio. */
const REENROLLMENT_FIELDS = [
  'documentTypeCode',
  'firstNames',
  'lastNames',
  'birthDate',
  'genderCode',
  'email',
  'phone',
  'address',
  'localityId',
  'neighborhoodId',
  'gradeCode',
  'groupName',
  'readyToGraduate',
  'status',
] as const;

/** Lo que hace falta para matricular de nuevo a un estudiante retirado. */
export interface ReenrollInput {
  /** Datos ya validados, los mismos de un alta normal. */
  data: CreateStudentRequest;
  /** Cuenta retirada a la que pertenece el documento. */
  taken: ReleasedDocument;
  source: ChangeSource;
  changedByUserId: string;
}

/**
 * Matricula en el colegio de la petición a un estudiante que otro colegio (o este
 * mismo) ya retiró. Lo usan el alta individual y la carga masiva, siempre dentro
 * de su transacción.
 */
@Injectable()
export class StudentReenrollmentWriter {
  constructor(
    private readonly identities: PublicIdentityWriter,
    private readonly history: StudentHistoryService,
  ) {}

  /**
   * Vincula al estudiante con su mismo usuario y deja su fila activa en este colegio.
   * @param tx Transacción abierta con el cliente del colegio de la petición.
   * @returns El id del estudiante en este colegio.
   * @throws Si otro colegio lo matriculó al mismo tiempo o la base rechaza la escritura.
   */
  async reenroll(tx: Prisma.TransactionClient, input: ReenrollInput): Promise<string> {
    const { data, taken, source, changedByUserId } = input;
    const { userId, released } = taken;
    // Si ya estudió aquí, su fila vieja sigue en el colegio: se reutiliza con su historial.
    const previous = await tx.student.findUnique({ where: { userId } });
    const studentId = previous?.id ?? randomUUID();

    await this.identities.reopenStudentIdentity(tx, {
      userId,
      studentId,
      newAccountEmail: released.pendingActivation ? data.email : null,
    });

    const now = new Date();
    const values = {
      ...data,
      phone: data.phone ?? null,
      address: data.address ?? null,
      groupName: data.groupName ?? null,
      readyToGraduate: data.readyToGraduate ?? false,
      birthDate: new Date(data.birthDate),
      status: 'ACTIVE' as const,
      dataUpdatedAt: now,
    };
    if (!previous) {
      await tx.student.create({ data: { ...values, id: studentId, userId }, select: { id: true } });
      return studentId;
    }
    await tx.student.update({
      where: { id: studentId },
      data: { ...values, withdrawnAt: null },
      select: { id: true },
    });
    await this.history.recordChanges(tx, {
      studentId,
      before: previous,
      after: { ...previous, ...values },
      fields: REENROLLMENT_FIELDS,
      source,
      changedByUserId,
    });
    return studentId;
  }
}
