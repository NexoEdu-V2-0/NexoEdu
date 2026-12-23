import { Injectable } from '@nestjs/common';
import { CorePrismaService } from '../core/prisma/core-prisma.service';

/** Comprueba la conexión de la API sin consultar datos de ningún colegio. */
@Injectable()
export class HealthRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /** Termina cuando PostgreSQL responde y propaga el error si falla la consulta. */
  async ping(): Promise<void> {
    await this.prisma.$queryRaw`SELECT 1`;
  }
}
