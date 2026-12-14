import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { PublicIdentityWriter } from './public-identity.writer';
import { StudentInvitationsService } from './student-invitations.service';
import { StudentsController } from './students.controller';
import { StudentsRepository } from './students.repository';
import { StudentsService } from './students.service';

/** Estudiantes (mínimo de HU-20). TenantPrismaFactory llega por el módulo global. */
@Module({
  imports: [AuthModule],
  controllers: [StudentsController],
  providers: [StudentsService, StudentsRepository, StudentInvitationsService, PublicIdentityWriter],
  exports: [PublicIdentityWriter],
})
export class StudentsModule {}
