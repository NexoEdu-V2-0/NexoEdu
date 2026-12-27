import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { CatalogsModule } from '../../core/catalogs/catalogs.module';
import { PublicIdentityWriter } from './public-identity.writer';
import { StudentHistoryRepository } from './student-history.repository';
import { StudentHistoryService } from './student-history.service';
import { StudentIdentityRepository } from './student-identity.repository';
import { StudentIdentityService } from './student-identity.service';
import { StudentInvitationsService } from './student-invitations.service';
import { StudentReenrollmentWriter } from './student-reenrollment.writer';
import { StudentProfileController } from './student-profile.controller';
import { StudentProfileService } from './student-profile.service';
import { StudentsController } from './students.controller';
import { StudentsRepository } from './students.repository';
import { StudentsService } from './students.service';

/** Alta y consultas de estudiantes. TenantPrismaFactory llega por el módulo global. */
@Module({
  imports: [AuthModule, CatalogsModule],
  controllers: [StudentsController, StudentProfileController],
  providers: [
    StudentsService,
    StudentsRepository,
    StudentInvitationsService,
    PublicIdentityWriter,
    StudentReenrollmentWriter,
    StudentIdentityRepository,
    StudentIdentityService,
    StudentProfileService,
    StudentHistoryService,
    StudentHistoryRepository,
  ],
  exports: [
    PublicIdentityWriter,
    StudentIdentityService,
    StudentHistoryService,
    StudentReenrollmentWriter,
    StudentInvitationsService,
  ],
})
export class StudentsModule {}
