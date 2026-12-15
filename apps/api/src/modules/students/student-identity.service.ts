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

  /** Devuelve cada documento normalizado encontrado con el id de su colegio. */
  findTakenDocuments(
    numbers: readonly string[],
  ): Promise<{ documentNumber: string; tenantId: string }[]> {
    return this.repository.findDocuments(numbers);
  }

  /** Indica si alguna cuenta ya usa el correo normalizado. */
  async isEmailTaken(email: string): Promise<boolean> {
    return (await this.findTakenEmails([email])).length > 0;
  }

  /** Devuelve los correos normalizados encontrados, incluidos los de administradores. */
  async findTakenEmails(emails: readonly string[]): Promise<string[]> {
    return (await this.repository.findEmails(emails)).map(({ email }) => email);
  }
}
