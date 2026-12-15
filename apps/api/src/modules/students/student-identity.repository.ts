import { Injectable } from '@nestjs/common';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';

/** Consultas del registro global de documentos y correos. */
@Injectable()
export class StudentIdentityRepository {
  constructor(private readonly db: CorePrismaService) {}

  /** Devuelve los documentos encontrados, el colegio y la cuenta de cada perfil. */
  findDocuments(numbers: readonly string[]) {
    return this.db.studentProfile.findMany({
      where: { documentNumber: { in: [...numbers] } },
      select: { documentNumber: true, tenantId: true, userId: true },
    });
  }

  /** Devuelve los correos encontrados, con el id de su cuenta, entre todas las cuentas del sistema. */
  findEmails(emails: readonly string[]) {
    return this.db.user.findMany({
      where: { email: { in: [...emails] } },
      select: { id: true, email: true },
    });
  }
}
