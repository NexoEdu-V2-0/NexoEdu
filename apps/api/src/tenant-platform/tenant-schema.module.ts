import { Module } from '@nestjs/common';
import { CorePrismaModule } from '../core/prisma/core-prisma.module';
import { TenantSchemaRepository } from './tenant-schema.repository';
import { TenantSchemaService } from './tenant-schema.service';

/** Exporta `TenantSchemaService` a los módulos que trabajan fuera de una petición. */
@Module({
  imports: [CorePrismaModule],
  providers: [TenantSchemaRepository, TenantSchemaService],
  exports: [TenantSchemaService],
})
export class TenantSchemaModule {}
