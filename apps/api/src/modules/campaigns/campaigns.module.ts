import { Module } from '@nestjs/common';
import { CampaignsController, DistrictCampaignsController } from './campaigns.controller';
import { CampaignsRepository } from './campaigns.repository';
import { CampaignsService } from './campaigns.service';

/** Gestión de campañas institucionales y distritales (HU-43). */
@Module({
  controllers: [CampaignsController, DistrictCampaignsController],
  providers: [CampaignsRepository, CampaignsService],
})
export class CampaignsModule {}
