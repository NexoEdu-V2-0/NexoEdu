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

/** El estudiante activó su cuenta, así que su correo ya no lo cambia la institución. */
export class AccountAlreadyActiveError extends Error {}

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

  /**
   * Vuelve a abrir la identidad de un estudiante retirado en el colegio de la
   * petición: conserva su usuario, abre otra membresía y mueve su perfil.
   * @param tx Transacción abierta con el cliente del colegio de la petición.
   * @param input Cuenta retirada y la fila que tendrá en este colegio.
   * @throws Si ya tiene otra membresía activa (índice único) o la base rechaza la escritura.
   */
  async reopenStudentIdentity(
    tx: Prisma.TransactionClient,
    input: { userId: string; studentId: string; newAccountEmail: string | null },
  ): Promise<void> {
    const { id: tenantId } = RequestContext.getTenantOrThrow();
    const { userId, studentId, newAccountEmail } = input;
    // Si dos colegios lo matriculan a la vez, el índice de una sola membresía
    // activa deja pasar a uno y al otro le deshace toda la transacción.
    await tx.$executeRaw`
      INSERT INTO public.tenant_memberships (id, user_id, tenant_id, role, updated_at)
      VALUES (gen_random_uuid(), ${userId}::uuid, ${tenantId}::uuid, 'STUDENT', now())`;
    await tx.$executeRaw`
      UPDATE public.student_profiles
      SET tenant_id = ${tenantId}::uuid, student_id = ${studentId}::uuid
      WHERE user_id = ${userId}::uuid`;
    if (newAccountEmail !== null) {
      // Solo si nunca activó la cuenta: el correo de una cuenta en uso no lo cambia un colegio.
      await tx.$executeRaw`
        UPDATE public.users SET email = ${newAccountEmail}, updated_at = now()
        WHERE id = ${userId}::uuid AND status = 'PENDING_ACTIVATION'`;
    }
  }

  /**
   * Corrige el documento de un estudiante en el registro global.
   * @param tx Transacción abierta con el cliente del colegio de la petición.
   * @param userId Cuenta del estudiante.
   * @param document Tipo y número ya validados.
   * @throws Si el documento es de otro estudiante (índice único) o si el registro
   *   ya no es de este colegio, por ejemplo porque lo acaban de trasladar.
   */
  async updateStudentDocument(
    tx: Prisma.TransactionClient,
    userId: string,
    document: { documentTypeCode: string; documentNumber: string },
  ): Promise<void> {
    const { id: tenantId } = RequestContext.getTenantOrThrow();
    const updated = await tx.$executeRaw`
      UPDATE public.student_profiles
      SET document_type_code = ${document.documentTypeCode},
        document_number = ${document.documentNumber}
      WHERE user_id = ${userId}::uuid AND tenant_id = ${tenantId}::uuid`;
    if (updated === 0) throw new Error('El estudiante no tiene su documento en esta institución.');
  }

  /**
   * Corrige el correo de una cuenta sin activar y cierra los enlaces que ya se
   * enviaron, para que no sirvan en el buzón equivocado.
   * @param tx Transacción abierta con el cliente del colegio de la petición.
   * @param userId Cuenta del estudiante.
   * @param email Correo ya normalizado.
   * @throws AccountAlreadyActiveError si la cuenta ya se activó.
   * @throws Si el correo es de otra cuenta (índice único).
   */
  async updatePendingEmail(
    tx: Prisma.TransactionClient,
    userId: string,
    email: string,
  ): Promise<void> {
    // El estado se revisa en el mismo UPDATE por si activa la cuenta justo ahora.
    const updated = await tx.$executeRaw`
      UPDATE public.users SET email = ${email}, updated_at = now()
      WHERE id = ${userId}::uuid AND status = 'PENDING_ACTIVATION'`;
    if (updated === 0) throw new AccountAlreadyActiveError();
    await tx.$executeRaw`
      UPDATE public.one_time_tokens SET used_at = now()
      WHERE user_id = ${userId}::uuid AND used_at IS NULL`;
  }

  /**
   * Cierra la membresía del estudiante en el colegio de la petición y todo lo que
   * le permitiría entrar: sesiones y enlaces de activación o de contraseña. La
   * cuenta no se deshabilita, porque la usará en su próximo colegio.
   * @param tx Transacción abierta con el cliente del colegio de la petición.
   * @param userId Cuenta del estudiante.
   * @param endReason Por qué se cierra: traslado o retiro.
   * @returns false si no tenía una membresía activa aquí; quien llama debe deshacer todo.
   */
  async closeStudentIdentity(
    tx: Prisma.TransactionClient,
    userId: string,
    endReason: 'TRANSFER' | 'WITHDRAWN',
  ): Promise<boolean> {
    const { id: tenantId } = RequestContext.getTenantOrThrow();
    const closed = await tx.$executeRaw`
      UPDATE public.tenant_memberships
      SET status = 'DISABLED', ended_at = now(), end_reason = ${endReason}, updated_at = now()
      WHERE user_id = ${userId}::uuid AND tenant_id = ${tenantId}::uuid
        AND role = 'STUDENT' AND status = 'ACTIVE'`;
    if (closed === 0) return false;
    await tx.$executeRaw`
      UPDATE public.refresh_tokens SET revoked_at = now()
      WHERE user_id = ${userId}::uuid AND revoked_at IS NULL`;
    await tx.$executeRaw`
      UPDATE public.one_time_tokens SET used_at = now()
      WHERE user_id = ${userId}::uuid AND used_at IS NULL`;
    return true;
  }
}
