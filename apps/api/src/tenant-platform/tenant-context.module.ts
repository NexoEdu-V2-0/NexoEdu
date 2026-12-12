import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TenantContextRepository } from './tenant-context.repository';
import { TenantContextService } from './tenant-context.service';
import { TenantGuard } from './tenant-resolver.guard';

/** Registra la resolución de colegio para las rutas que la requieren. */
@Module({
  providers: [
    TenantContextRepository,
    TenantContextService,
    { provide: APP_GUARD, useClass: TenantGuard },
  ],
})
export class TenantContextModule {}
