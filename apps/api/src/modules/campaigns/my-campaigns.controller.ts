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
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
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
@Roles(Role.STUDENT)
@TenantScoped()
@Controller('me/campaigns')
export class MyCampaignsController {
  constructor(private readonly myCampaigns: MyCampaignsService) {}

  /** Campañas abiertas que el estudiante cumple, Graduados primero. */
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Ver mis campañas' })
  @ApiOkResponse({ type: [MyCampaignCardDto] })
  list(@CurrentUser() user: AuthenticatedUser): Promise<MyCampaignCard[]> {
    return this.myCampaigns.list(user.id);
  }

  /** Inscribe al estudiante; repetirlo no cambia nada. */
  @Post(':origin/:id/enroll')
  @HttpCode(200)
  @SensitiveThrottle()
  @ApiOperation({ summary: 'Inscribirme en una campaña' })
  @ApiParam({ name: 'origin', enum: Object.values(CampaignOrigin) })
  @ApiOkResponse({ type: MyCampaignCardDto })
  @ApiNotFoundResponse({ description: 'La campaña no está abierta para este estudiante.' })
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
  @ApiOperation({ summary: 'Actualizar mis datos en una campaña' })
  @ApiParam({ name: 'origin', enum: Object.values(CampaignOrigin) })
  @ApiOkResponse({ type: MyCampaignCardDto })
  @ApiNotFoundResponse({ description: 'La campaña no está abierta para este estudiante.' })
  updateData(
    @CurrentUser() user: AuthenticatedUser,
    @Param('origin', originPipe) origin: CampaignOrigin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CampaignDataUpdateDto,
  ): Promise<MyCampaignCard> {
    return this.myCampaigns.updateData(user.id, origin, id, input);
  }
}
