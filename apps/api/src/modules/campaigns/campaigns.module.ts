import { Module } from '@nestjs/common';
import { CampaignsController, DistrictCampaignsController } from './campaigns.controller';
import { CampaignsRepository } from './campaigns.repository';
import { CampaignsService } from './campaigns.service';
import { EligibilityRepository } from './eligibility.repository';
import { EligibilityService } from './eligibility.service';

/**
 * Gestión de campañas institucionales y distritales (HU-43) y quién puede
 * verlas (HU-42). EligibilityService se exporta para seguimiento y notificaciones.
 */
@Module({
  controllers: [CampaignsController, DistrictCampaignsController],
  providers: [CampaignsRepository, CampaignsService, EligibilityRepository, EligibilityService],
  exports: [EligibilityService],
})
export class CampaignsModule {}
