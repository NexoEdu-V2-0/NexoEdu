import { Global, Module } from '@nestjs/common';
import { CorePrismaService } from './core-prisma.service';

/**
 * Módulo global: cualquier repositorio puede inyectar CorePrismaService sin
 * importar este módulo. Se registra una sola vez en AppModule.
 */
@Global()
@Module({
  providers: [CorePrismaService],
  exports: [CorePrismaService],
})
export class CorePrismaModule {}
