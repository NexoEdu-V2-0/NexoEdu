import { Module } from '@nestjs/common';
import { CampaignsController, DistrictCampaignsController } from './campaigns.controller';
import { CampaignsRepository } from './campaigns.repository';
import { CampaignsService } from './campaigns.service';
import { EligibilityRepository } from './eligibility.repository';
import { EligibilityService } from './eligibility.service';
import { FollowUpController } from './follow-up.controller';
import { FollowUpRepository } from './follow-up.repository';
import { FollowUpService } from './follow-up.service';

/**
 * Gestión de campañas institucionales y distritales (HU-43) y quién puede
 * verlas (HU-42), con su seguimiento (HU-47). EligibilityService se exporta para seguimiento y notificaciones.
 */
@Module({
  // FollowUpController va primero: sus rutas tienen un segmento fijo
  // (INSTITUTIONAL o DISTRICT) y así no compiten con las de :id.
  controllers: [FollowUpController, CampaignsController, DistrictCampaignsController],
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
