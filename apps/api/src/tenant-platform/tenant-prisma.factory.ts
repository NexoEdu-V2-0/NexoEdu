import { ForbiddenException, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/tenant/client';
import { loadTenantDbConfig, type TenantDbConfig } from '../config/env';
import { RequestContext } from '../common/context/request-context';
import { assertTenantSchemaName } from './migrations/tenant-migration.rules';

/** Tipo del cliente de un colegio (generado desde prisma/tenant). */
export type TenantPrismaClient = PrismaClient;

/**
 * Entrega el cliente Prisma del schema de un colegio (HU-19, contratos.md §4.1).
 * Es, junto con CorePrismaService, el único lugar donde se crea un PrismaClient.
 *
 * Estrategia del ADR 0006: un cliente por schema con el adaptador
 * `PrismaPg({ connectionString: DATABASE_URL, max }, { schema })`. Prisma pone
 * el schema en cada consulta, así que nunca usamos `SET search_path` (en una
 * conexión compartida haría que un colegio leyera datos de otro).
 *
 * Los clientes se guardan en una caché con límite: si hay más colegios que
 * TENANT_CLIENT_CACHE_SIZE, se cierra el que lleva más tiempo sin usarse.
 */
@Injectable()
export class TenantPrismaFactory implements OnModuleDestroy {
  private readonly logger = new Logger(TenantPrismaFactory.name);
  /**
   * Caché LRU hecha con un Map: el Map recuerda el orden de inserción, así que
   * al usar un cliente lo sacamos y lo volvemos a meter para dejarlo al final.
   * El primero del Map siempre es el que lleva más tiempo sin usarse.
   */
  private readonly clients = new Map<string, TenantPrismaClient>();

  /** @param config se puede pasar en las pruebas; por defecto sale de las variables de entorno. */
  constructor(private readonly config: TenantDbConfig = loadTenantDbConfig()) {}

  /**
   * Cliente del colegio de la petición actual. El schema sale de RequestContext
   * (lo llena el TenantGuard con la membresía del usuario), nunca de algo que
   * mande el cliente.
   * @returns el cliente atado al schema del colegio.
   * @throws ForbiddenException si la petición no tiene colegio (se falla cerrado).
   */
  forCurrentTenant(): TenantPrismaClient {
    let schemaName: string;
    try {
      schemaName = RequestContext.getTenantOrThrow().schemaName;
    } catch {
      throw new ForbiddenException();
    }
    return this.forSchema(schemaName);
  }

  /**
   * Cliente de un schema concreto. Solo para provisioning, runner, métricas y
   * pruebas: en un endpoint se usa forCurrentTenant().
   * @param schemaName schema del colegio (`tenant_` + 12 hex).
   * @returns el mismo cliente si ya estaba en la caché; si no, uno nuevo.
   * @throws Error si el nombre no cumple `^tenant_[0-9a-f]{12}$`.
   */
  forSchema(schemaName: string): TenantPrismaClient {
    assertTenantSchemaName(schemaName);

    const cached = this.clients.get(schemaName);
    if (cached) {
      // Lo movemos al final: ahora es el más recién usado.
      this.clients.delete(schemaName);
      this.clients.set(schemaName, cached);
      return cached;
    }

    const adapter = new PrismaPg(
      { connectionString: this.config.databaseUrl, max: this.config.poolMax },
      { schema: schemaName },
    );
    const client = new PrismaClient({ adapter });
    this.clients.set(schemaName, client);
    this.evictIfFull();
    return client;
  }

  /** Cierra todos los clientes al apagar la API. */
  async onModuleDestroy(): Promise<void> {
    const clients = [...this.clients.values()];
    this.clients.clear();
    await Promise.all(clients.map((client) => client.$disconnect()));
  }

  /**
   * Si la caché se pasó del límite, cierra el cliente que lleva más tiempo sin usarse.
   * Ojo: no esperamos el `$disconnect` porque forSchema es síncrono (así lo pide
   * el contrato). Con un límite de 20 colegios, el expulsado lleva rato sin uso.
   */
  private evictIfFull(): void {
    if (this.clients.size <= this.config.clientCacheSize) return;
    const [oldestSchema, oldestClient] = this.clients.entries().next().value as [
      string,
      TenantPrismaClient,
    ];
    this.clients.delete(oldestSchema);
    oldestClient.$disconnect().catch((error: unknown) => {
      this.logger.warn(`No se pudo cerrar el cliente de ${oldestSchema}: ${String(error)}`);
    });
  }
}
