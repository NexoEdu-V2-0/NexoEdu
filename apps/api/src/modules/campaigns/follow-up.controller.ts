import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { CampaignOrigin, Role } from '@nexoedu/shared';
import { NoContextualAccess } from '../../common/decorators/no-contextual-access.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import {
  CampaignFollowUpCsvQueryDto,
  CampaignFollowUpDto,
  CampaignFollowUpQueryDto,
} from './dto/follow-up.dto';
import { FollowUpService, type FollowUpCsvFile } from './follow-up.service';

function csvFile(file: FollowUpCsvFile): StreamableFile {
  return new StreamableFile(Buffer.from(file.content, 'utf8'), {
    type: 'text/csv; charset=utf-8',
    disposition: `attachment; filename="${file.fileName}"`,
  });
}

/**
 * Seguimiento de campañas (HU-47). El origen va fijo en cada ruta para que
 * cada una tenga su propio rol: la institucional es del admin de su colegio y
 * la distrital del superadmin, que no tiene colegio.
 */
@ApiTags('Seguimiento de campañas')
@ApiBearerAuth()
@Controller('campaigns')
export class FollowUpController {
  constructor(private readonly followUp: FollowUpService) {}

  /** Seguimiento de una campaña del propio colegio (incluida Graduados). */
  @Get('INSTITUTIONAL/:id/follow-up')
  @Roles(Role.INSTITUTION_ADMIN)
  @TenantScoped()
  @ApiOperation({ summary: 'Ver el seguimiento de una campaña del colegio' })
  @ApiOkResponse({ type: CampaignFollowUpDto })
  @ApiNotFoundResponse({ description: 'La campaña no existe en este colegio.' })
  institutional(@Param('id', ParseUUIDPipe) id: string, @Query() query: CampaignFollowUpQueryDto) {
    return this.followUp.getFollowUp(CampaignOrigin.INSTITUTIONAL, id, query);
  }

  /** CSV del seguimiento de una campaña del propio colegio. */
  @Get('INSTITUTIONAL/:id/follow-up.csv')
  @NoContextualAccess()
  @Roles(Role.INSTITUTION_ADMIN)
  @TenantScoped()
  @SensitiveThrottle()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Descargar en CSV el seguimiento de una campaña del colegio' })
  @ApiProduces('text/csv; charset=utf-8')
  @ApiOkResponse({ description: 'CSV con colegio, nombres, grado, grupo, estado y fechas.' })
  @ApiNotFoundResponse({ description: 'La campaña no existe en este colegio.' })
  async institutionalCsv(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: CampaignFollowUpCsvQueryDto,
  ): Promise<StreamableFile> {
    return csvFile(await this.followUp.getFollowUpCsv(CampaignOrigin.INSTITUTIONAL, id, query));
  }

  /** Seguimiento de una distrital, sumando los colegios de su alcance. */
  @Get('DISTRICT/:id/follow-up')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Ver el seguimiento de una campaña distrital' })
  @ApiOkResponse({ type: CampaignFollowUpDto })
  @ApiNotFoundResponse({ description: 'La campaña distrital no existe.' })
  district(@Param('id', ParseUUIDPipe) id: string, @Query() query: CampaignFollowUpQueryDto) {
    return this.followUp.getFollowUp(CampaignOrigin.DISTRICT, id, query);
  }

  /** CSV del seguimiento de una distrital, con el colegio de cada estudiante. */
  @Get('DISTRICT/:id/follow-up.csv')
  @Roles(Role.SUPER_ADMIN)
  @SensitiveThrottle()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Descargar en CSV el seguimiento de una campaña distrital' })
  @ApiProduces('text/csv; charset=utf-8')
  @ApiOkResponse({ description: 'CSV con colegio, nombres, grado, grupo, estado y fechas.' })
  @ApiNotFoundResponse({ description: 'La campaña distrital no existe.' })
  async districtCsv(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: CampaignFollowUpCsvQueryDto,
  ): Promise<StreamableFile> {
    return csvFile(await this.followUp.getFollowUpCsv(CampaignOrigin.DISTRICT, id, query));
  }
}
