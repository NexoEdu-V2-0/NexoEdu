import { Module } from '@nestjs/common';
import { loadMigrationConfig } from '../../config/env';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import { TenantMigrationRepository } from './tenant-migration.repository';
import { TenantMigrator } from './tenant-migrator';

/**
 * Expone TenantMigrator para que el provisioning (HU-22) migre el schema de un
 * colegio nuevo. No se registra en AppModule: lo importa el módulo que lo use.
 *
 * Ojo: al importarlo, la API necesita DIRECT_URL (contratos.md §9), porque
 * `prisma migrate` no puede ir por el pooler de transacciones.
 */
@Module({
  providers: [
    {
      provide: TenantMigrationRepository,
      useFactory: (db: CorePrismaService) => new TenantMigrationRepository(db),
      inject: [CorePrismaService],
    },
    {
      provide: TenantMigrator,
      useFactory: (repository: TenantMigrationRepository) =>
        new TenantMigrator(repository, loadMigrationConfig().directUrl),
      inject: [TenantMigrationRepository],
    },
  ],
  exports: [TenantMigrator],
})
export class TenantMigrationsModule {}
