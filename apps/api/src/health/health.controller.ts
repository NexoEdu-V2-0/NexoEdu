import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { CorePrismaService } from '../core/prisma/core-prisma.service';

/** Respuesta del endpoint de salud (es una clase para que Swagger la documente). */
export class HealthResponse {
  @ApiProperty({ description: 'La API responde (si contesta, siempre es "ok")', enum: ['ok'] })
  api!: 'ok';

  @ApiProperty({ description: 'Resultado de consultar la base de datos', enum: ['ok', 'error'] })
  database!: 'ok' | 'error';
}

/**
 * Endpoint de salud: lo usan Render (health check), Docker (HEALTHCHECK)
 * y la página de inicio de la web para saber si todo está arriba.
 */
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: CorePrismaService) {}

  /**
   * GET /health
   * Siempre responde 200 si la API está viva, e informa aparte si la base
   * responde. Así un problema de la base no reinicia la API en bucle.
   */
  @Public()
  @Get()
  @ApiOperation({ summary: 'Estado de la API y de la base de datos' })
  @ApiOkResponse({ type: HealthResponse })
  async check(): Promise<HealthResponse> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { api: 'ok', database: 'ok' };
    } catch {
      return { api: 'ok', database: 'error' };
    }
  }
}
