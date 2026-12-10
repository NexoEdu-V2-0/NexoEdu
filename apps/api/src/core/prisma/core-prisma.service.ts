import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/core/client';
import { loadConfig } from '../../config/env';

/**
 * Cliente de Prisma para el schema `public` (Core): usuarios, colegios,
 * membresías, catálogos, auditoría…
 *
 * Es el único lugar de la API (junto con TenantPrismaFactory, que llega en S1)
 * donde se crea un PrismaClient. Los repositorios lo reciben por inyección.
 * Para los datos de un colegio NO sirve: esos viven en su propio schema.
 *
 * Usa el adaptador estándar de PostgreSQL (`pg`) con DATABASE_URL, así que
 * funciona igual con Supabase, con un Postgres en Docker o con el de la Alcaldía.
 */
@Injectable()
export class CorePrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    const { databaseUrl } = loadConfig();
    super({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  }

  /** Cierra las conexiones al apagar la API (por ejemplo, en cada despliegue). */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
