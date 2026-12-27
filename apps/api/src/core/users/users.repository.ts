import { Injectable } from '@nestjs/common';
import { CorePrismaService } from '../prisma/core-prisma.service';

/** Consulta la identidad y la membresía registradas en Core. */
@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /** Busca la cuenta por correo normalizado y devuelve null si no existe. */
  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  /** Busca la cuenta por UUID y devuelve null si no existe. */
  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  /** Devuelve la única membresía activa con su colegio, si existe. */
  findActiveMembershipWithTenant(userId: string) {
    return this.prisma.tenantMembership.findFirst({
      where: { userId, status: 'ACTIVE' },
      include: { tenant: { select: { id: true, name: true, status: true, schemaName: true } } },
    });
  }

  /** Devuelve la membresía más reciente, activa o cerrada, o null si nunca tuvo. */
  findLatestMembership(userId: string) {
    return this.prisma.tenantMembership.findFirst({
      where: { userId },
      orderBy: { startedAt: 'desc' },
      select: { role: true, status: true, endReason: true },
    });
  }
}
