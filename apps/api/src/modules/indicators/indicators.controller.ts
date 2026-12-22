import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  Role,
  type DistrictIndicators,
  type RecalculateIndicatorsResponse,
  type SchoolIndicators,
} from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { DistrictIndicatorsQueryDto, IndicatorsQueryDto } from './dto/indicators-query.dto';
import {
  DistrictIndicatorsDto,
  RecalculateIndicatorsResponseDto,
  SchoolIndicatorsDto,
} from './dto/indicators-response.dto';
import { IndicatorsService } from './indicators.service';

/** Tableros de indicadores (HU-53). Leen solo las tablas de métricas. */
@ApiTags('Indicadores')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'El rol de la sesión no puede ver este tablero.' })
@Controller('indicators')
export class IndicatorsController {
  constructor(private readonly indicators: IndicatorsService) {}

  /** Indicadores del colegio del administrador. */
  @Get('school')
  @Roles(Role.INSTITUTION_ADMIN)
  @TenantScoped()
  @ApiOperation({ summary: 'Indicadores del colegio' })
  @ApiOkResponse({ type: SchoolIndicatorsDto })
  @ApiBadRequestResponse({ description: 'El rango de fechas no es válido.' })
  school(@Query() query: IndicatorsQueryDto): Promise<SchoolIndicators> {
    return this.indicators.school(query);
  }

  /** Indicadores del distrito y comparación entre colegios. */
  @Get('district')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Indicadores del distrito',
    description:
      'Los conteos de 1 a 4 llegan como "LT5". Si el cálculo de un colegio falló ese día, ' +
      'el distrito sale sin él y la respuesta no lo avisa (queda en el log de la API).',
  })
  @ApiOkResponse({ type: DistrictIndicatorsDto })
  @ApiBadRequestResponse({ description: 'El rango de fechas o un filtro no es válido.' })
  @ApiNotFoundResponse({ description: 'La campaña distrital no existe.' })
  district(@Query() query: DistrictIndicatorsQueryDto): Promise<DistrictIndicators> {
    return this.indicators.district(query);
  }

  /** Vuelve a calcular los indicadores de hoy en segundo plano. */
  @Post('recalculate')
  @HttpCode(202)
  @Roles(Role.SUPER_ADMIN)
  @SensitiveThrottle()
  @ApiOperation({ summary: 'Recalcular los indicadores de hoy' })
  @ApiAcceptedResponse({ type: RecalculateIndicatorsResponseDto })
  @ApiConflictResponse({ description: 'Ya hay un cálculo en curso (METRICS_RUN_IN_PROGRESS).' })
  recalculate(): Promise<RecalculateIndicatorsResponse> {
    return this.indicators.recalculate();
  }
}
