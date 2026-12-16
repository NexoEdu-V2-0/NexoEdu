import { Injectable } from '@nestjs/common';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';

/**
 * Lee del schema del colegio lo que la sesión muestra del estudiante. Va aparte de
 * StudentsModule porque ese módulo ya importa AuthModule y se haría un ciclo; es el
 * mismo caso de ActivationStudentRepository.
 */
@Injectable()
export class SessionStudentRepository {
  constructor(private readonly tenants: TenantPrismaFactory) {}

  /**
   * Nombres y apellidos del estudiante de esta cuenta, en el schema ya resuelto desde su membresía.
   * @returns Los nombres, o null si la cuenta no tiene estudiante en el colegio.
   */
  findNames(userId: string): Promise<{ firstNames: string; lastNames: string } | null> {
    return this.tenants.forCurrentTenant().student.findUnique({
      where: { userId },
      select: { firstNames: true, lastNames: true },
    });
  }
}
