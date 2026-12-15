import type { PrismaClient } from '../../generated/core/client';
import { tenantSql } from '../tenant-sql';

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

/** Estado de una migración en la `_prisma_migrations` de un colegio. */
export interface AppliedMigrationRow {
  name: string;
  /** APPLIED: terminó bien · FAILED: falló y nadie la ha resuelto · ROLLED_BACK: ya se resolvió. */
  state: 'APPLIED' | 'FAILED' | 'ROLLED_BACK';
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

  /**
   * Lee la `_prisma_migrations` del schema de un colegio. Es solo lectura; el
   * schema entra por `tenantSql`, que lo valida.
   * @param schemaName schema del colegio.
   * @returns una fila por migración; vacío si el colegio todavía no tiene la tabla.
   */
  async listMigrationStates(schemaName: string): Promise<AppliedMigrationRow[]> {
    const schema = tenantSql(schemaName);
    // Un colegio nuevo no tiene la tabla (ni el schema): ahí todo está pendiente.
    const tables = await this.db.$queryRaw<{ found: boolean }[]>`
      SELECT true AS found FROM information_schema.tables
      WHERE table_schema = ${schemaName} AND table_name = '_prisma_migrations'`;
    if (tables.length === 0) return [];
    return this.db.$queryRaw<AppliedMigrationRow[]>`
      SELECT migration_name AS name,
        CASE
          WHEN rolled_back_at IS NOT NULL THEN 'ROLLED_BACK'
          WHEN finished_at IS NOT NULL THEN 'APPLIED'
          ELSE 'FAILED'
        END AS state
      FROM ${schema}._prisma_migrations`;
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
