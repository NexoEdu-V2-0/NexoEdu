import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { RequestContext } from '../../common/context/request-context';
import { Prisma } from '../../generated/tenant/client';

/** Datos ya validados y normalizados para registrar la identidad de un estudiante. */
export interface StudentIdentityInput {
  studentId: string;
  email: string;
  documentTypeCode: string;
  documentNumber: string;
}

/**
 * Escribe en public con SQL parametrizado porque el cliente Prisma del colegio
 * solo modela sus propias tablas. Así las escrituras comparten la transacción.
 */
@Injectable()
export class PublicIdentityWriter {
  /**
   * Registra una cuenta pendiente de activación y su documento en public.
   * @param tx Transacción abierta con el cliente del colegio de la petición.
   * @param input Identidad validada con el UUID reservado para la fila del colegio.
   * @returns El UUID de usuario que debe usarse al insertar la fila del colegio.
   * @throws Si falta el contexto del colegio o la base rechaza la escritura.
   */
  async createStudentIdentity(
    tx: Prisma.TransactionClient,
    input: StudentIdentityInput,
  ): Promise<{ userId: string }> {
    const [identity] = await this.createManyStudentIdentities(tx, [input]);
    return identity;
  }

  /**
   * Registra un bloque de identidades nuevas en la transacción del colegio.
   * @param tx Transacción abierta con el cliente del colegio de la petición.
   * @param inputs Identidades validadas en el orden de las filas por insertar.
   * @returns Los UUID de usuario en el mismo orden que las entradas.
   * @throws Si falta el contexto del colegio o la base rechaza alguna escritura.
   */
  async createManyStudentIdentities(
    tx: Prisma.TransactionClient,
    inputs: readonly StudentIdentityInput[],
  ): Promise<{ userId: string }[]> {
    const { id: tenantId } = RequestContext.getTenantOrThrow();
    if (inputs.length === 0) return [];

    const identities = inputs.map((input) => ({ ...input, userId: randomUUID() }));
    const users = identities.map(
      ({ userId, email }) => Prisma.sql`(${userId}::uuid, ${email}, now())`,
    );
    const memberships = identities.map(
      ({ userId }) =>
        Prisma.sql`(gen_random_uuid(), ${userId}::uuid, ${tenantId}::uuid, 'STUDENT', now())`,
    );
    const profiles = identities.map(
      ({ documentTypeCode, documentNumber, userId, studentId }) =>
        Prisma.sql`(gen_random_uuid(), ${documentTypeCode}, ${documentNumber},
          ${tenantId}::uuid, ${userId}::uuid, ${studentId}::uuid)`,
    );

    await tx.$executeRaw`
      INSERT INTO public.users (id, email, updated_at)
      VALUES ${Prisma.join(users)}`;
    await tx.$executeRaw`
      INSERT INTO public.tenant_memberships (id, user_id, tenant_id, role, updated_at)
      VALUES ${Prisma.join(memberships)}`;
    await tx.$executeRaw`
      INSERT INTO public.student_profiles (
        id, document_type_code, document_number, tenant_id, user_id, student_id
      ) VALUES ${Prisma.join(profiles)}`;

    return identities.map(({ userId }) => ({ userId }));
  }
}
