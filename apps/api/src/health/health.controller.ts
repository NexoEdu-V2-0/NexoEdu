import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** Respuesta del endpoint de salud. */
export interface HealthResponse {
  /** La API responde (si contesta, siempre es "ok"). */
  api: 'ok';
  /** Resultado de consultar la base de datos. */
  database: 'ok' | 'error';
}

/**
 * Endpoint de salud: lo usan Render (health check), Docker (HEALTHCHECK)
 * y la página de inicio de la web para saber si todo está arriba.
 */
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * GET /health
   * Siempre responde 200 si la API está viva, e informa aparte si la base
   * responde. Así un problema de la base no reinicia la API en bucle.
   */
  @Get()
  async check(): Promise<HealthResponse> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { api: 'ok', database: 'ok' };
    } catch {
      return { api: 'ok', database: 'error' };
    }
  }
}
