import { Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';

const startupTimeoutMs = 2_000;

/** Mantiene la conexión compartida y permite decidir si se pueden usar colas. */
export class QueueService implements OnApplicationShutdown {
  private constructor(readonly connection: Redis | null) {}

  /**
   * Comprueba Redis al iniciar con un tiempo máximo de espera.
   * @param redisUrl URL opcional de Redis, con TLS si empieza por rediss://.
   * @returns Un servicio habilitado solo si Redis respondió al PING.
   */
  static async connect(redisUrl: string | undefined): Promise<QueueService> {
    const logger = new Logger(QueueService.name);
    if (!redisUrl) {
      logger.warn('REDIS_URL sin configurar. La API inicia sin colas.');
      return new QueueService(null);
    }

    let connection: Redis | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const { protocol, hostname } = new URL(redisUrl);
      if (!hostname || (protocol !== 'redis:' && protocol !== 'rediss:')) {
        throw new Error('URL de Redis inválida.');
      }

      connection = new Redis(redisUrl, {
        lazyConnect: true,
        enableOfflineQueue: false,
        maxRetriesPerRequest: null,
        connectTimeout: startupTimeoutMs,
      });
      const redis = connection;
      redis.on('error', () => {
        // El arranque avisa en el catch. Después, isEnabled refleja el estado de reconexión.
        // El cliente imprimiría el error original si no hay un listener.
      });
      await Promise.race([
        redis.connect().then(() => redis.ping()),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new Error('Redis no respondió.')), startupTimeoutMs);
        }),
      ]);
      logger.log('Redis disponible. Colas habilitadas.');
      return new QueueService(connection);
    } catch {
      connection?.disconnect();
      logger.warn('No se pudo conectar a Redis. La API inicia sin colas.');
      return new QueueService(null);
    } finally {
      clearTimeout(timeout);
    }
  }

  /** Indica si la conexión compartida está lista para enviar trabajos. */
  isEnabled(): boolean {
    return this.connection?.status === 'ready';
  }

  /** Cierra la conexión compartida cuando se apaga la aplicación. */
  onApplicationShutdown(): void {
    this.connection?.disconnect();
  }
}
