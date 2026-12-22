import { Module } from '@nestjs/common';
import { ContextualAccessController } from './contextual-access.controller';
import { ContextualAccessRepository } from './contextual-access.repository';
import { ContextualAccessService } from './contextual-access.service';

/** Acceso contextual del superadmin (HU-21). Exporta el servicio para el TenantGuard. */
@Module({
  controllers: [ContextualAccessController],
  providers: [ContextualAccessService, ContextualAccessRepository],
  exports: [ContextualAccessService],
})
export class ContextualAccessModule {}
