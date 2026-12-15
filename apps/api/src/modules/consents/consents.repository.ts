import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { RequestContext } from '../../common/context/request-context';
import type { Prisma } from '../../generated/tenant/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';

const current = { isCurrent: true } as const;

/** Lee y escribe políticas y aceptaciones en el schema del colegio resuelto. */
@Injectable()
export class ConsentsRepository {
  constructor(private readonly tenants: TenantPrismaFactory) {}

  /** Devuelve la política vigente del colegio de la petición. */
  currentPolicy() {
    return this.tenants.forCurrentTenant().consentPolicy.findFirst({ where: current });
  }

  /** Consulta el perfil propio y su aceptación de la política vigente. */
  studentConsent(userId: string) {
    return this.tenants.forCurrentTenant().student.findUnique({
      where: { userId },
      select: {
        id: true,
        birthDate: true,
        consentRecords: {
          where: { userId, policy: current },
          select: { id: true },
          take: 1,
        },
      },
    });
  }

  /** Guarda la aceptación sin exponer los datos del acudiente si falla la escritura. */
  async insert(data: Prisma.ConsentRecordUncheckedCreateInput): Promise<string> {
    try {
      const record = await this.tenants.forCurrentTenant().consentRecord.create({
        data,
        select: { id: true },
      });
      return record.id;
    } catch {
      throw new InternalServerErrorException('No se pudo guardar la aceptación.');
    }
  }

  /** Publica la versión nueva en la misma transacción que retira la anterior. */
  publish(version: string, content: string, publishedByUserId: string) {
    const { id } = RequestContext.getTenantOrThrow();
    return this.tenants.forCurrentTenant().$transaction(async (tx) => {
      // Dos administradores del mismo colegio pueden publicar al mismo tiempo.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 0))`;
      await tx.consentPolicy.updateMany({ where: current, data: { isCurrent: false } });
      return tx.consentPolicy.create({
        data: { version, content, publishedByUserId, isCurrent: true },
      });
    });
  }
}
