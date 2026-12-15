import { Injectable } from '@nestjs/common';
import { StudentIdentityRepository } from './student-identity.repository';

/** Consulta interna de unicidad global para el alta individual y la carga masiva. */
@Injectable()
export class StudentIdentityService {
  constructor(private readonly repository: StudentIdentityRepository) {}

  /** Indica si el documento normalizado ya pertenece a un estudiante. */
  async isDocumentTaken(documentNumber: string): Promise<boolean> {
    return (await this.findTakenDocuments([documentNumber])).length > 0;
  }

  /**
   * Devuelve cada documento normalizado encontrado con el id de su colegio
   * y el de la cuenta (`userId`) a la que pertenece.
   */
  findTakenDocuments(
    numbers: readonly string[],
  ): Promise<{ documentNumber: string; tenantId: string; userId: string }[]> {
    return this.repository.findDocuments(numbers);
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
}
