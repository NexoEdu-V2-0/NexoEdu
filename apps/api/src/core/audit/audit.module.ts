import { Global, Module } from '@nestjs/common';
import { AuditRepository } from './audit.repository';
import { AuditService } from './audit.service';

/**
 * Módulo global de auditoría: cualquier servicio puede inyectar AuditService
 * sin importar este módulo. El repositorio no se exporta.
 */
@Global()
@Module({
  providers: [AuditService, AuditRepository],
  exports: [AuditService],
})
export class AuditModule {}
