import { Injectable } from '@nestjs/common';
import { RequestContext } from '../../common/context/request-context';
import { StudentIdentityRepository } from './student-identity.repository';
import type { TakenDocument } from './student-reenrollment.rules';

/** Consulta interna de unicidad global para el alta individual y la carga masiva. */
@Injectable()
export class StudentIdentityService {
  constructor(private readonly repository: StudentIdentityRepository) {}

  /** Busca un documento normalizado; `undefined` si nadie lo tiene. */
  async findTakenDocument(documentNumber: string): Promise<TakenDocument | undefined> {
    return (await this.findTakenDocuments([documentNumber]))[0];
  }

  /**
   * Devuelve cada documento normalizado encontrado con el id de su colegio
   * y el de la cuenta (`userId`) a la que pertenece. Si su colegio ya lo retiró,
   * trae también `released`: ese documento se puede volver a matricular.
   */
  async findTakenDocuments(numbers: readonly string[]): Promise<TakenDocument[]> {
    const profiles = await this.repository.findDocuments(numbers);
    const withdrawn = profiles.filter(({ user }) => user.memberships.length === 0);
    const birthDates = await this.findBirthDates(withdrawn);

    return profiles.map(({ documentNumber, documentTypeCode, tenantId, userId, user }) => {
      const birthDate = birthDates.get(documentNumber);
      // Sin fecha para comparar no lo damos por liberado: ante la duda, sigue ocupado.
      if (!birthDate) return { documentNumber, tenantId, userId };
      const released = {
        documentTypeCode,
        birthDate,
        accountEmail: user.email,
        pendingActivation: user.status === 'PENDING_ACTIVATION',
      };
      return { documentNumber, tenantId, userId, released };
    });
  }

  /** Fechas de nacimiento (YYYY-MM-DD) por documento, con una consulta por colegio. */
  private async findBirthDates(
    profiles: { documentNumber: string; tenant: { schemaName: string } }[],
  ): Promise<Map<string, string>> {
    const bySchema = new Map<string, string[]>();
    for (const { documentNumber, tenant } of profiles) {
      bySchema.set(tenant.schemaName, [...(bySchema.get(tenant.schemaName) ?? []), documentNumber]);
    }
    const found = new Map<string, string>();
    for (const [schemaName, documentNumbers] of bySchema) {
      for (const row of await this.repository.findBirthDates(schemaName, documentNumbers)) {
        found.set(row.documentNumber, row.birthDate.toISOString().slice(0, 10));
      }
    }
    return found;
  }

  /** Nombre del colegio de la petición, para los correos al estudiante. */
  findCurrentSchoolName(): Promise<string> {
    return this.repository.findSchoolName(RequestContext.getTenantOrThrow().id);
  }

  /** Indica si alguna cuenta ya usa el correo normalizado. */
  async isEmailTaken(email: string): Promise<boolean> {
    return (await this.findTakenEmails([email])).length > 0;
  }

  /**
   * Devuelve los correos normalizados encontrados, incluidos los de administradores,
   * cada uno con el id de la cuenta que lo usa (`userId`).
   */
  async findTakenEmails(emails: readonly string[]): Promise<{ email: string; userId: string }[]> {
    // Devolvemos el id porque la carga masiva (HU-37) necesita saber si un correo
    // ocupado es de este mismo estudiante, que se está actualizando (ADR 0014),
    // o de otra cuenta, que sería un error de la fila.
    return (await this.repository.findEmails(emails)).map(({ id, email }) => ({
      email,
      userId: id,
    }));
  }

  /**
   * Busca el correo de cada cuenta, por ejemplo para mostrar quién subió una carga.
   * @param userIds Cuentas de una página (máximo 100).
   * @returns Un mapa id → correo. Una cuenta que no existe no aparece.
   */
  async findEmailsByUserIds(userIds: readonly string[]): Promise<Map<string, string>> {
    // Igual que findPendingActivation: las cuentas están en public y entre schemas
    // no hay join, así que va en una consulta aparte con los ids de la página.
    const unique = [...new Set(userIds)];
    if (unique.length === 0) return new Map();
    const users = await this.repository.findEmailsByIds(unique);
    return new Map(users.map(({ id, email }) => [id, email]));
  }

  /**
   * Dice cuáles de estas cuentas siguen pendientes de activación.
   * @param userIds Cuentas de una página de la lista (máximo 100).
   * @returns Los ids pendientes; vacío si no llega ninguno.
   */
  async findPendingActivation(userIds: readonly string[]): Promise<Set<string>> {
    // Las cuentas viven en public y los estudiantes en el schema del colegio, y entre
    // schemas no hay join. Por eso es una consulta aparte, solo con los de la página.
    if (userIds.length === 0) return new Set();
    const pending = await this.repository.findPendingActivation(userIds);
    return new Set(pending.map(({ id }) => id));
  }

  /**
   * Todas las cuentas de estudiante del colegio que siguen sin activar, para poder
   * filtrar la lista antes de paginarla.
   * @param tenantId Colegio de la petición; nunca uno que mande el cliente.
   * @returns Los ids de usuario con membresía de estudiante en el colegio; vacío si no hay.
   */
  async findPendingActivationUserIdsInSchool(tenantId: string): Promise<string[]> {
    const pending = await this.repository.findPendingActivationByTenant(tenantId);
    return pending.map(({ id }) => id);
  }
}
