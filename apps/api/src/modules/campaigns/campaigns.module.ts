import { Module } from '@nestjs/common';
import { StorageModule } from '../../infrastructure/storage/storage.module';
import { CampaignsController, DistrictCampaignsController } from './campaigns.controller';
import { CampaignsRepository } from './campaigns.repository';
import { CampaignsService } from './campaigns.service';
import { EligibilityRepository } from './eligibility.repository';
import { EligibilityService } from './eligibility.service';
import { FollowUpRepository } from './follow-up.repository';
import { FollowUpService } from './follow-up.service';

/**
 * Gestión de campañas institucionales y distritales (HU-43) y quién puede
 * verlas (HU-42), con su seguimiento (HU-47). EligibilityService se exporta para seguimiento y notificaciones.
 */
@Module({
  imports: [StorageModule],
  controllers: [CampaignsController, DistrictCampaignsController],
  providers: [
    CampaignsRepository,
    CampaignsService,
    EligibilityRepository,
    EligibilityService,
    FollowUpRepository,
    FollowUpService,
  ],
  exports: [EligibilityService],
})
export class CampaignsModule {}
