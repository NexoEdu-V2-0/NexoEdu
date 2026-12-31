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
import { XLSX_CONTENT_TYPE } from '../../common/utils/xlsx-sheet';
import {
  CampaignFollowUpExportQueryDto,
  CampaignFollowUpDto,
  CampaignFollowUpQueryDto,
} from './dto/follow-up.dto';
import { FollowUpService, type FollowUpXlsxFile } from './follow-up.service';

function xlsxFile(file: FollowUpXlsxFile): StreamableFile {
  return new StreamableFile(file.content, {
    type: XLSX_CONTENT_TYPE,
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
  @ApiOperation({ summary: 'Ver el seguimiento de una campaña de la institución' })
  @ApiOkResponse({ type: CampaignFollowUpDto })
  @ApiNotFoundResponse({ description: 'La campaña no existe en esta institución.' })
  institutional(@Param('id', ParseUUIDPipe) id: string, @Query() query: CampaignFollowUpQueryDto) {
    return this.followUp.getFollowUp(CampaignOrigin.INSTITUTIONAL, id, query);
  }

  /** Excel del seguimiento de una campaña del propio colegio. */
  @Get('INSTITUTIONAL/:id/follow-up.xlsx')
  @NoContextualAccess()
  @Roles(Role.INSTITUTION_ADMIN)
  @TenantScoped()
  @SensitiveThrottle()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Descargar en Excel el seguimiento de una campaña de la institución' })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiOkResponse({ description: 'Excel con institución, nombres, grado, grupo, estado y fechas.' })
  @ApiNotFoundResponse({ description: 'La campaña no existe en esta institución.' })
  async institutionalXlsx(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: CampaignFollowUpExportQueryDto,
  ): Promise<StreamableFile> {
    return xlsxFile(await this.followUp.getFollowUpXlsx(CampaignOrigin.INSTITUTIONAL, id, query));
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

  /** Excel del seguimiento de una distrital, con el colegio de cada estudiante. */
  @Get('DISTRICT/:id/follow-up.xlsx')
  @Roles(Role.SUPER_ADMIN)
  @SensitiveThrottle()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Descargar en Excel el seguimiento de una campaña distrital' })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiOkResponse({ description: 'Excel con institución, nombres, grado, grupo, estado y fechas.' })
  @ApiNotFoundResponse({ description: 'La campaña distrital no existe.' })
  async districtXlsx(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: CampaignFollowUpExportQueryDto,
  ): Promise<StreamableFile> {
    return xlsxFile(await this.followUp.getFollowUpXlsx(CampaignOrigin.DISTRICT, id, query));
  }
}
