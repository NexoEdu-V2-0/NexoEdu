import { Global, Module } from '@nestjs/common';
import { TenantPrismaFactory } from './tenant-prisma.factory';

/**
 * Módulo global: cualquier repositorio de un módulo de colegio (students,
 * campaigns…) puede inyectar TenantPrismaFactory sin importar este módulo.
 */
@Global()
@Module({
  providers: [{ provide: TenantPrismaFactory, useFactory: () => new TenantPrismaFactory() }],
  exports: [TenantPrismaFactory],
})
export class TenantPrismaModule {}
