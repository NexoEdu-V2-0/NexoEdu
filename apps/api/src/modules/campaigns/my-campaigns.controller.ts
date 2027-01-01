import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { CampaignOrigin, Role, type MyCampaignCard } from '@nexoedu/shared';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { CampaignDataUpdateDto, MyCampaignCardDto } from './dto/my-campaigns.dto';
import { MyCampaignsService } from './my-campaigns.service';

const originPipe = new ParseEnumPipe(CampaignOrigin);

/** Campañas del estudiante o egresado de la sesión (HU-44). */
@ApiTags('Mis campañas')
@ApiBearerAuth()
@ApiErrorResponses({
  403: 'Tu rol no tiene permiso para esta acción o no has aceptado la política vigente de la institución (CONSENT_REQUIRED).',
})
@Roles(Role.STUDENT)
@TenantScoped()
@Controller('me/campaigns')
export class MyCampaignsController {
  constructor(private readonly myCampaigns: MyCampaignsService) {}

  /** Campañas abiertas que el estudiante cumple, Graduados primero. */
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Ver mis campañas',
    description:
      '**Rol:** Estudiante\n\nSolo las campañas abiertas que cumple, con Graduados primero.',
  })
  @ApiOkResponse({ type: [MyCampaignCardDto] })
  @ApiErrorResponses({ 404: 'No tienes un perfil de estudiante en esta institución.' })
  list(@CurrentUser() user: AuthenticatedUser): Promise<MyCampaignCard[]> {
    return this.myCampaigns.list(user.id);
  }

  /** Inscribe al estudiante; repetirlo no cambia nada. */
  @Post(':origin/:id/enroll')
  @HttpCode(200)
  @SensitiveThrottle()
  @ApiOperation({
    summary: 'Inscribirme en una campaña',
    description:
      '**Rol:** Estudiante\n\nSi la campaña no está abierta para el estudiante responde 404. Repetirlo no cambia nada.',
  })
  @ApiParam({
    name: 'origin',
    description: 'Origen de la campaña.',
    enum: Object.values(CampaignOrigin),
    enumName: 'CampaignOrigin',
  })
  @ApiOkResponse({ type: MyCampaignCardDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña.', format: 'uuid' })
  @ApiErrorResponses(
    { 404: 'La campaña no está abierta para este estudiante.' },
    { throttle: true },
  )
  enroll(
    @CurrentUser() user: AuthenticatedUser,
    @Param('origin', originPipe) origin: CampaignOrigin,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MyCampaignCard> {
    return this.myCampaigns.enroll(user.id, origin, id);
  }

  /** Guarda los datos que pide la campaña y la marca como actualizada. */
  @Put(':origin/:id/data')
  @SensitiveThrottle()
  @ApiOperation({
    summary: 'Actualizar mis datos en una campaña',
    description:
      '**Rol:** Estudiante\n\nSolo acepta los campos que pide la campaña. Si no estaba inscrito, lo inscribe en el mismo paso.',
  })
  @ApiParam({
    name: 'origin',
    description: 'Origen de la campaña.',
    enum: Object.values(CampaignOrigin),
    enumName: 'CampaignOrigin',
  })
  @ApiOkResponse({ type: MyCampaignCardDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña.', format: 'uuid' })
  @ApiErrorResponses(
    {
      400: 'Algún dato no es válido o la campaña no lo pide.',
      404: 'La campaña no está abierta para este estudiante.',
    },
    { throttle: true },
  )
  updateData(
    @CurrentUser() user: AuthenticatedUser,
    @Param('origin', originPipe) origin: CampaignOrigin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CampaignDataUpdateDto,
  ): Promise<MyCampaignCard> {
    return this.myCampaigns.updateData(user.id, origin, id, input);
  }
}
