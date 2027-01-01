import { Controller, Get, Header, HttpCode, Post, Query, StreamableFile } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import {
  Role,
  type DistrictIndicators,
  type RecalculateIndicatorsResponse,
  type SchoolIndicators,
} from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { XLSX_CONTENT_TYPE } from '../../common/utils/xlsx-sheet';
import { DistrictIndicatorsQueryDto, IndicatorsQueryDto } from './dto/indicators-query.dto';
import {
  DistrictIndicatorsDto,
  RecalculateIndicatorsResponseDto,
  SchoolIndicatorsDto,
} from './dto/indicators-response.dto';
import { IndicatorsExportService, type IndicatorsXlsxFile } from './indicators-export.service';
import { IndicatorsService } from './indicators.service';

function xlsxFile(file: IndicatorsXlsxFile): StreamableFile {
  return new StreamableFile(file.content, {
    type: XLSX_CONTENT_TYPE,
    disposition: `attachment; filename="${file.fileName}"`,
  });
}

/** Tableros de indicadores (HU-53) y su exportación (HU-57). Leen solo las tablas de métricas. */
@ApiTags('Indicadores')
@ApiBearerAuth()
@ApiErrorResponses({ 403: 'El rol de la sesión no puede ver este tablero.' })
@Controller('indicators')
export class IndicatorsController {
  constructor(
    private readonly indicators: IndicatorsService,
    private readonly exports: IndicatorsExportService,
  ) {}

  /** Indicadores del colegio del administrador. */
  @Get('school')
  @Roles(Role.INSTITUTION_ADMIN)
  @TenantScoped()
  @ApiOperation({
    summary: 'Indicadores de la institución',
    description:
      '**Rol:** Administrador de la institución\n\nLas fechas son de Bogotá, ambas incluidas, y el rango no puede pasar de 366 días.',
  })
  @ApiOkResponse({ type: SchoolIndicatorsDto })
  @ApiErrorResponses({ 400: 'El rango de fechas no es válido.' })
  school(@Query() query: IndicatorsQueryDto): Promise<SchoolIndicators> {
    return this.indicators.school(query);
  }

  /** Indicadores del distrito y comparación entre colegios. */
  @Get('district')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Indicadores del distrito',
    description:
      '**Rol:** Superadmin\n\nLos conteos de 1 a 4 llegan como "LT5". Si el cálculo de una institución falló ese día, el distrito sale sin él y la respuesta no lo avisa (queda en el log de la API).',
  })
  @ApiOkResponse({ type: DistrictIndicatorsDto })
  @ApiErrorResponses({
    400: 'El rango de fechas o un filtro no es válido.',
    404: 'La campaña distrital no existe.',
  })
  district(@Query() query: DistrictIndicatorsQueryDto): Promise<DistrictIndicators> {
    return this.indicators.district(query);
  }

  /** Excel del tablero del colegio, con los mismos filtros. */
  @Get('school.xlsx')
  @Roles(Role.INSTITUTION_ADMIN)
  @TenantScoped()
  @SensitiveThrottle()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Descargar en Excel los indicadores de la institución',
    description: '**Rol:** Administrador de la institución\n\nUsa los mismos filtros del tablero.',
  })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiOkResponse({
    description: 'Excel con fecha, indicador, desglose, valor, categoría y cantidad.',
    content: { [XLSX_CONTENT_TYPE]: { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiErrorResponses({ 400: 'El rango de fechas no es válido.' }, { throttle: true })
  async schoolXlsx(@Query() query: IndicatorsQueryDto): Promise<StreamableFile> {
    return xlsxFile(await this.exports.schoolXlsx(query));
  }

  /** Excel del tablero distrital, con los mismos filtros. */
  @Get('district.xlsx')
  @Roles(Role.SUPER_ADMIN)
  @SensitiveThrottle()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Descargar en Excel los indicadores del distrito',
    description: '**Rol:** Superadmin\n\nLos conteos de 1 a 4 salen como "menos de 5".',
  })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiOkResponse({
    description: 'Excel del distrito, con la comparación por institución.',
    content: { [XLSX_CONTENT_TYPE]: { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiErrorResponses(
    { 400: 'El rango de fechas o un filtro no es válido.', 404: 'La campaña distrital no existe.' },
    { throttle: true },
  )
  async districtXlsx(@Query() query: DistrictIndicatorsQueryDto): Promise<StreamableFile> {
    return xlsxFile(await this.exports.districtXlsx(query));
  }

  /** Vuelve a calcular los indicadores de hoy en segundo plano. */
  @Post('recalculate')
  @HttpCode(202)
  @Roles(Role.SUPER_ADMIN)
  @SensitiveThrottle()
  @ApiOperation({
    summary: 'Recalcular los indicadores de hoy',
    description: '**Rol:** Superadmin\n\nEl cálculo sigue en segundo plano. Queda auditado.',
  })
  @ApiAcceptedResponse({ type: RecalculateIndicatorsResponseDto })
  @ApiErrorResponses(
    { 409: 'Ya hay un cálculo en curso (METRICS_RUN_IN_PROGRESS).' },
    { throttle: true },
  )
  recalculate(): Promise<RecalculateIndicatorsResponse> {
    return this.indicators.recalculate();
  }
}
