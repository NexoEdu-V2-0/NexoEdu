import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { PublicIdentityWriter } from './public-identity.writer';
import { StudentHistoryRepository } from './student-history.repository';
import { StudentHistoryService } from './student-history.service';
import { StudentInvitationsService } from './student-invitations.service';
import { StudentProfileController } from './student-profile.controller';
import { StudentProfileService } from './student-profile.service';
import { StudentsController } from './students.controller';
import { StudentsRepository } from './students.repository';
import { StudentsService } from './students.service';

/** Estudiantes (mínimo de HU-20). TenantPrismaFactory llega por el módulo global. */
@Module({
  imports: [AuthModule],
  controllers: [StudentsController, StudentProfileController],
  providers: [
    StudentsService,
    StudentsRepository,
    StudentInvitationsService,
    PublicIdentityWriter,
    StudentProfileService,
    StudentHistoryService,
    StudentHistoryRepository,
  ],
  exports: [PublicIdentityWriter, StudentHistoryService],
})
export class StudentsModule {}
