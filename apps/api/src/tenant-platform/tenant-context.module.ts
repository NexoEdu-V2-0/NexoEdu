import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConsentGuard } from '../common/guards/consent.guard';
import { ContextualAccessModule } from '../core/contextual-access/contextual-access.module';
import { ConsentsModule } from '../modules/consents/consents.module';
import { TenantContextRepository } from './tenant-context.repository';
import { TenantContextService } from './tenant-context.service';
import { TenantGuard } from './tenant-resolver.guard';

/** Registra la resolución de colegio para las rutas que la requieren. */
@Module({
  imports: [ConsentsModule, ContextualAccessModule],
  providers: [
    TenantContextRepository,
    TenantContextService,
    { provide: APP_GUARD, useClass: TenantGuard },
    { provide: APP_GUARD, useClass: ConsentGuard },
  ],
  exports: [TenantContextService],
})
export class TenantContextModule {}
