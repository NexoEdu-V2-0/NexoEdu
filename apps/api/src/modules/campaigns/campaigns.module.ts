import { Module } from '@nestjs/common';
import { CatalogsModule } from '../../core/catalogs/catalogs.module';
import { StorageModule } from '../../infrastructure/storage/storage.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { StudentsModule } from '../students/students.module';
import { CampaignNotifier } from './campaign-notifier';
import {
  CampaignStagesController,
  DistrictCampaignStagesController,
} from './campaign-stages.controller';
import { CampaignStagesRepository } from './campaign-stages.repository';
import { CampaignStagesService } from './campaign-stages.service';
import { CampaignDocumentsController } from './campaign-documents.controller';
import { CampaignDocumentsRepository } from './campaign-documents.repository';
import { CampaignDocumentsService } from './campaign-documents.service';
import { DocumentPurgeScheduler } from './document-purge.scheduler';
import { DocumentPurgeService } from './document-purge.service';
import { MyCampaignDocumentsController } from './my-campaign-documents.controller';
import { MyCampaignDocumentsService } from './my-campaign-documents.service';
import { CampaignsController, DistrictCampaignsController } from './campaigns.controller';
import { CampaignRemindersController } from './campaign-reminders.controller';
import { CampaignRemindersRepository } from './campaign-reminders.repository';
import { CampaignRemindersService } from './campaign-reminders.service';
import { CampaignsRepository } from './campaigns.repository';
import { CampaignsService } from './campaigns.service';
import { EligibilityRepository } from './eligibility.repository';
import { EligibilityService } from './eligibility.service';
import { FollowUpController } from './follow-up.controller';
import { FollowUpRepository } from './follow-up.repository';
import { FollowUpService } from './follow-up.service';
import { MyCampaignsController } from './my-campaigns.controller';
import { MyCampaignsRepository } from './my-campaigns.repository';
import { MyCampaignsService } from './my-campaigns.service';
import { SchoolDistrictCampaignsController } from './school-district-campaigns.controller';
import { SchoolDistrictCampaignsRepository } from './school-district-campaigns.repository';
import { SchoolDistrictCampaignsService } from './school-district-campaigns.service';
import { WeeklyRemindersRepository } from './weekly-reminders.repository';
import { WeeklyRemindersScheduler } from './weekly-reminders.scheduler';
import { WeeklyRemindersService } from './weekly-reminders.service';

/**
 * Gestión de campañas institucionales y distritales (HU-43) y quién puede
 * verlas (HU-42), con su seguimiento (HU-47) y Mis campañas del estudiante
 * (HU-44) y el recordatorio semanal (HU-51). EligibilityService se exporta para
 * seguimiento y notificaciones, y CampaignsService para que los tableros muestren
 * el título de cada campaña.
 */
@Module({
  imports: [CatalogsModule, StorageModule, StudentsModule, NotificationsModule],
  // FollowUpController va primero: sus rutas tienen un segmento fijo
  // (INSTITUTIONAL o DISTRICT) y así no compiten con las de :id.
  controllers: [
    FollowUpController,
    CampaignRemindersController,
    CampaignStagesController,
    DistrictCampaignStagesController,
    CampaignDocumentsController,
    MyCampaignDocumentsController,
    CampaignsController,
    DistrictCampaignsController,
    MyCampaignsController,
    SchoolDistrictCampaignsController,
  ],
  providers: [
    CampaignNotifier,
    CampaignsRepository,
    CampaignRemindersRepository,
    CampaignRemindersService,
    CampaignDocumentsRepository,
    CampaignDocumentsService,
    DocumentPurgeScheduler,
    DocumentPurgeService,
    MyCampaignDocumentsService,
    CampaignsService,
    CampaignStagesRepository,
    CampaignStagesService,
    EligibilityRepository,
    EligibilityService,
    FollowUpRepository,
    FollowUpService,
    MyCampaignsRepository,
    MyCampaignsService,
    SchoolDistrictCampaignsRepository,
    SchoolDistrictCampaignsService,
    WeeklyRemindersRepository,
    WeeklyRemindersScheduler,
    WeeklyRemindersService,
  ],
  exports: [CampaignsService, EligibilityService, CampaignNotifier],
})
export class CampaignsModule {}
