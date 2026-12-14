import { Injectable } from '@nestjs/common';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';

/** Consulta la fecha de nacimiento para la activación, antes de que exista una sesión. */
@Injectable()
export class ActivationStudentRepository {
  constructor(private readonly tenants: TenantPrismaFactory) {}

  /**
   * Lee la fecha del estudiante en el schema ya resuelto desde su membresía.
   * @returns La fecha de nacimiento o null si el perfil no existe.
   */
  async findBirthDate(userId: string): Promise<Date | null> {
    const student = await this.tenants.forCurrentTenant().student.findUnique({
      where: { userId },
      select: { birthDate: true },
    });
    return student?.birthDate ?? null;
  }
}
