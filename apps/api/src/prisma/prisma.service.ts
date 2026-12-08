import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { loadConfig } from '../config/env';

/**
 * Cliente de Prisma compartido por toda la API.
 *
 * Usa el adaptador estándar de PostgreSQL (`pg`) con DATABASE_URL, así que
 * funciona igual con Supabase, con un Postgres en Docker o con el de la Alcaldía.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    const { databaseUrl } = loadConfig();
    super({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  }

  /** Cierra las conexiones al apagar la API (por ejemplo, en cada despliegue). */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
