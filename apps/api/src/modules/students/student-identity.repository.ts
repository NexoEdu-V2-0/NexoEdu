import { Injectable } from '@nestjs/common';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';

/** Consultas del registro global de documentos y correos. */
@Injectable()
export class StudentIdentityRepository {
  constructor(
    private readonly db: CorePrismaService,
    private readonly tenants: TenantPrismaFactory,
  ) {}

  /**
   * Devuelve los documentos encontrados con su colegio y su cuenta. `memberships`
   * trae solo la activa: vacío significa que su colegio ya lo retiró.
   */
  findDocuments(numbers: readonly string[]) {
    return this.db.studentProfile.findMany({
      where: { documentNumber: { in: [...numbers] } },
      select: {
        documentNumber: true,
        documentTypeCode: true,
        tenantId: true,
        userId: true,
        tenant: { select: { schemaName: true } },
        user: {
          select: {
            email: true,
            status: true,
            memberships: { where: { status: 'ACTIVE' }, select: { id: true } },
          },
        },
      },
    });
  }

  /**
   * Fecha de nacimiento de estudiantes ya retirados, leída del schema del colegio
   * que los retiró. Es la única lectura fuera del colegio de la petición y no sale
   * de la API: solo sirve para comprobar que el documento es de la misma persona (ADR 0017).
   */
  findBirthDates(schemaName: string, documentNumbers: readonly string[]) {
    return this.tenants.forSchema(schemaName).student.findMany({
      where: { documentNumber: { in: [...documentNumbers] }, withdrawnAt: { not: null } },
      select: { documentNumber: true, birthDate: true },
    });
  }

  /** Nombre de un colegio, para los correos. */
  async findSchoolName(tenantId: string): Promise<string> {
    const { name } = await this.db.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { name: true },
    });
    return name;
  }

  /** Devuelve los correos encontrados, con el id de su cuenta, entre todas las cuentas del sistema. */
  findEmails(emails: readonly string[]) {
    return this.db.user.findMany({
      where: { email: { in: [...emails] } },
      select: { id: true, email: true },
    });
  }

  /** Devuelve las cuentas de la lista que todavía no se han activado. */
  /** Correo de cada una de estas cuentas. */
  findEmailsByIds(userIds: readonly string[]) {
    return this.db.user.findMany({
      where: { id: { in: [...userIds] } },
      select: { id: true, email: true },
    });
  }

  findPendingActivation(userIds: readonly string[]) {
    return this.db.user.findMany({
      where: { id: { in: [...userIds] }, status: 'PENDING_ACTIVATION' },
      select: { id: true },
    });
  }

  /**
   * Cuentas sin activar que son o fueron estudiantes de este colegio. No pedimos
   * que la membresía siga activa: un trasladado que nunca activó sigue saliendo
   * como pendiente en la lista de su colegio anterior, y el filtro debe coincidir.
   */
  findPendingActivationByTenant(tenantId: string) {
    return this.db.user.findMany({
      where: {
        status: 'PENDING_ACTIVATION',
        memberships: { some: { tenantId, role: 'STUDENT' } },
      },
      select: { id: true },
    });
  }
}
