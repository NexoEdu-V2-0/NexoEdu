import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { CampaignQueryDto } from './dto/campaign.dto';
import { CampaignFollowUpDto, CampaignFollowUpQueryDto } from './dto/follow-up.dto';
import {
  SchoolDistrictCampaignDto,
  SchoolDistrictCampaignPageDto,
} from './dto/school-district-campaign.dto';
import { SchoolDistrictCampaignsService } from './school-district-campaigns.service';

/** Campañas de la Alcaldía que alcanzan al colegio del administrador. Solo lectura. */
@ApiTags('Campañas distritales de la institución')
@ApiBearerAuth()
@Roles(Role.INSTITUTION_ADMIN)
@TenantScoped()
@Controller('school/district-campaigns')
export class SchoolDistrictCampaignsController {
  constructor(private readonly campaigns: SchoolDistrictCampaignsService) {}

  /** Lista las distritales publicadas con el avance del colegio. */
  @Get()
  @ApiOperation({ summary: 'Listar las campañas distritales que alcanzan a la institución' })
  @ApiOkResponse({ type: SchoolDistrictCampaignPageDto })
  list(@Query() query: CampaignQueryDto) {
    return this.campaigns.list(query);
  }

  /** Información de una distrital y el avance del colegio. */
  @Get(':id')
  @ApiOperation({ summary: 'Consultar una campaña distrital desde la institución' })
  @ApiOkResponse({ type: SchoolDistrictCampaignDto })
  @ApiNotFoundResponse({ description: 'La campaña no existe o no alcanza a esta institución.' })
  find(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.find(id);
  }

  /** Estudiantes del colegio que participaron y los que faltan. */
  @Get(':id/follow-up')
  @ApiOperation({ summary: 'Ver el avance de los estudiantes de la institución en una distrital' })
  @ApiOkResponse({ type: CampaignFollowUpDto })
  @ApiNotFoundResponse({ description: 'La campaña no existe o no alcanza a esta institución.' })
  followUp(@Param('id', ParseUUIDPipe) id: string, @Query() query: CampaignFollowUpQueryDto) {
    return this.campaigns.getFollowUp(id, query);
  }
}
