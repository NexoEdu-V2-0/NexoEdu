import { Module } from '@nestjs/common';
import { PublicIdentityWriter } from './public-identity.writer';
import { StudentsController } from './students.controller';
import { StudentsRepository } from './students.repository';
import { StudentsService } from './students.service';

/** Estudiantes (mínimo de HU-20). TenantPrismaFactory llega por el módulo global. */
@Module({
  controllers: [StudentsController],
  providers: [StudentsService, StudentsRepository, PublicIdentityWriter],
  exports: [PublicIdentityWriter],
})
export class StudentsModule {}
