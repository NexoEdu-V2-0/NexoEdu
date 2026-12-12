import type { PrismaClient } from '../../generated/core/client';

/** Colegio que el runner tiene que migrar. */
export interface TenantToMigrate {
  id: string;
  schemaName: string;
}

/** Una fila de `public.tenant_migration_runs`. */
export interface MigrationRunRecord {
  tenantId: string;
  migrationName: string;
  status: 'APPLIED' | 'FAILED' | 'SKIPPED';
  error: string | null;
  startedAt: Date;
  finishedAt: Date;
}

/**
 * Acceso a `public` para el runner de migraciones: qué colegios hay, el
 * historial de ejecuciones y el candado. Solo consultas, sin reglas.
 *
 * Recibe un cliente de Core ya creado: dentro de la API es CorePrismaService;
 * en el script `db:migrate:tenants` es un cliente con DIRECT_URL, porque el
 * candado necesita una conexión de sesión.
 */
export class TenantMigrationRepository {
  constructor(private readonly db: PrismaClient) {}

  /**
   * Colegios a migrar: ACTIVE, PROVISIONING y ERROR (los INACTIVE se dejan
   * quietos). En orden de creación para que el reporte salga siempre igual.
   */
  listTenantsToMigrate(): Promise<TenantToMigrate[]> {
    return this.db.tenant.findMany({
      where: { status: { in: ['ACTIVE', 'PROVISIONING', 'ERROR'] } },
      select: { id: true, schemaName: true },
      // schemaName desempata a los que se crearon en el mismo instante.
      orderBy: [{ createdAt: 'asc' }, { schemaName: 'asc' }],
    });
  }

  /** Busca el colegio dueño de un schema. Devuelve null si no existe. */
  findTenantBySchema(schemaName: string): Promise<TenantToMigrate | null> {
    return this.db.tenant.findUnique({
      where: { schemaName },
      select: { id: true, schemaName: true },
    });
  }

  /** Guarda el resultado de una ejecución (una fila por migración). */
  async recordRuns(records: MigrationRunRecord[]): Promise<void> {
    await this.db.tenantMigrationRun.createMany({ data: records });
  }

  /** Anota en el colegio cuál es la última migración que tiene aplicada. */
  async updateSchemaVersion(tenantId: string, schemaVersion: string): Promise<void> {
    await this.db.tenant.update({ where: { id: tenantId }, data: { schemaVersion } });
  }

  /**
   * Intenta tomar el candado del runner sin esperar.
   * @param key número del candado (ver TENANT_MIGRATIONS_LOCK_KEY).
   * @returns true si lo tomó; false si otra ejecución ya lo tiene.
   */
  async tryLock(key: bigint): Promise<boolean> {
    const rows = await this.db.$queryRaw<{ locked: boolean }[]>`
      SELECT pg_try_advisory_lock(${key}) AS locked`;
    return rows[0]?.locked === true;
  }

  /** Suelta el candado. Si la conexión se cae, Postgres lo suelta solo. */
  async unlock(key: bigint): Promise<void> {
    await this.db.$queryRaw`SELECT pg_advisory_unlock(${key})`;
  }
}
