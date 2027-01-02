import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CampaignOrigin, Role } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { CampaignStagesService } from './campaign-stages.service';
import { AdvanceCampaignStageDto } from './dto/campaign-stages.dto';
import { CampaignDetailDto } from './dto/campaign.dto';

/** Etapas de las campañas del colegio de la sesión. */
@ApiTags('Campañas institucionales')
@ApiBearerAuth()
@Roles(Role.INSTITUTION_ADMIN)
@TenantScoped()
@Controller('campaigns/:id/stages')
export class CampaignStagesController {
  constructor(private readonly stages: CampaignStagesService) {}

  /** Pasa a la etapa siguiente y avisa a los inscritos. */
  @Post('advance')
  @HttpCode(200)
  @SensitiveThrottle()
  @ApiOperation({ summary: 'Pasar una campaña institucional a la siguiente etapa' })
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiNotFoundResponse({ description: 'La campaña no existe en esta institución.' })
  @ApiConflictResponse({ description: 'La campaña no puede pasar de etapa.' })
  advance(@Param('id', ParseUUIDPipe) id: string, @Body() input: AdvanceCampaignStageDto) {
    return this.stages.advance(CampaignOrigin.INSTITUTIONAL, id, input);
  }
}

/** Etapas de las campañas distritales: solo las mueve la Alcaldía. */
@ApiTags('Campañas distritales')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN)
@Controller('district-campaigns/:id/stages')
export class DistrictCampaignStagesController {
  constructor(private readonly stages: CampaignStagesService) {}

  /** Pasa a la etapa siguiente y avisa a los inscritos y a sus colegios. */
  @Post('advance')
  @HttpCode(200)
  @SensitiveThrottle()
  @ApiOperation({ summary: 'Pasar una campaña distrital a la siguiente etapa' })
  @ApiOkResponse({ type: CampaignDetailDto })
  @ApiNotFoundResponse({ description: 'La campaña no existe.' })
  @ApiConflictResponse({ description: 'La campaña no puede pasar de etapa.' })
  advance(@Param('id', ParseUUIDPipe) id: string, @Body() input: AdvanceCampaignStageDto) {
    return this.stages.advance(CampaignOrigin.DISTRICT, id, input);
  }
}
