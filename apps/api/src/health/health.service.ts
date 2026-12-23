import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { HealthRepository } from './health.repository';

/** La aplicación está disponible solo si puede consultar la base de datos. */
@Injectable()
export class HealthService {
  constructor(private readonly repository: HealthRepository) {}

  /**
   * @returns El estado de salud tras verificar la conexión.
   * @throws ServiceUnavailableException si PostgreSQL no responde.
   */
  async check() {
    try {
      await this.repository.ping();
    } catch {
      // Evitamos que los detalles del cliente de PostgreSQL lleguen al log del filtro.
      throw new ServiceUnavailableException();
    }
    return { status: 'ok', db: 'up' } as const;
  }
}
