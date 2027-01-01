import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '../common/decorators/api-error-responses.decorator';
import { Public } from '../common/decorators/public.decorator';
import { HealthService } from './health.service';

/** Respuesta de salud que documenta Swagger cuando ambas comprobaciones pasan. */
export class HealthResponse {
  @ApiProperty({ description: 'La API está disponible', enum: ['ok'] })
  status!: 'ok';

  @ApiProperty({ description: 'PostgreSQL responde', enum: ['up'] })
  db!: 'up';
}

/** Comprobación pública de disponibilidad para Docker y Render. */
@ApiTags('Salud')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** Devuelve el estado de la API y PostgreSQL. El filtro global procesa los fallos. */
  @Public()
  @Get()
  @ApiOperation({
    summary: 'Estado de la API y de la base de datos',
    description:
      '**Rol:** Pública\n\nLa usan Docker y Render para saber si la API está disponible.',
  })
  @ApiOkResponse({ type: HealthResponse })
  @ApiErrorResponses(
    {
      503: 'PostgreSQL no está disponible. Error INTERNAL_ERROR con identificador de correlación.',
    },
    { auth: false },
  )
  check(): Promise<HealthResponse> {
    return this.health.check();
  }
}
