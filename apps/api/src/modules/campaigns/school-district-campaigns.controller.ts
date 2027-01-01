import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags, ApiParam } from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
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
@ApiErrorResponses({ 403: 'Tu rol no tiene permiso para esta acción.' })
@Roles(Role.INSTITUTION_ADMIN)
@TenantScoped()
@Controller('school/district-campaigns')
export class SchoolDistrictCampaignsController {
  constructor(private readonly campaigns: SchoolDistrictCampaignsService) {}

  /** Lista las distritales publicadas con el avance del colegio. */
  @Get()
  @ApiOperation({
    summary: 'Listar las campañas distritales que alcanzan a la institución',
    description:
      '**Rol:** Administrador de la institución\n\nSolo lectura. Solo distritales publicadas cuyo alcance incluye a la institución.',
  })
  @ApiOkResponse({ type: SchoolDistrictCampaignPageDto })
  list(@Query() query: CampaignQueryDto) {
    return this.campaigns.list(query);
  }

  /** Información de una distrital y el avance del colegio. */
  @Get(':id')
  @ApiOperation({
    summary: 'Consultar una campaña distrital desde la institución',
    description:
      '**Rol:** Administrador de la institución\n\nSolo lectura. Una campaña ajena o en borrador responde 404, no 403.',
  })
  @ApiOkResponse({ type: SchoolDistrictCampaignDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña distrital.', format: 'uuid' })
  @ApiErrorResponses({ 404: 'La campaña no existe o no alcanza a esta institución.' })
  find(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.find(id);
  }

  /** Estudiantes del colegio que participaron y los que faltan. */
  @Get(':id/follow-up')
  @ApiOperation({
    summary: 'Ver el avance de los estudiantes de la institución en una distrital',
    description:
      '**Rol:** Administrador de la institución\n\nSolo lectura. Cuenta solo a los estudiantes de la institución.',
  })
  @ApiOkResponse({ type: CampaignFollowUpDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña distrital.', format: 'uuid' })
  @ApiErrorResponses({ 404: 'La campaña no existe o no alcanza a esta institución.' })
  followUp(@Param('id', ParseUUIDPipe) id: string, @Query() query: CampaignFollowUpQueryDto) {
    return this.campaigns.getFollowUp(id, query);
  }
}
