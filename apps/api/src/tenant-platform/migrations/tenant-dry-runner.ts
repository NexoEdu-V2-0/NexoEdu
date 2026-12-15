import { Client } from 'pg';
import {
  assertTenantSchemaName,
  checkTenantMigrationSql,
  summarizeMigrationError,
  type TenantMigrationFile,
} from './tenant-migration.rules';

/** Lo que dejó el ensayo de las migraciones pendientes en un colegio. */
export interface DryRunResult {
  /** Migración que falló en el ensayo, o null si todas pasaron. */
  failedMigration: string | null;
  /** Mensaje corto y sin datos de conexión. Solo si falló. */
  error: string | null;
  /** Migraciones `no-transaction` que no se pudieron ensayar (ver más abajo). */
  skipped: string[];
}

/**
 * Ensaya las migraciones pendientes de un colegio sin dejar nada guardado.
 * Es una función para que las pruebas del migrator puedan pasar una falsa.
 */
export type TenantDryRunner = (
  schemaName: string,
  pending: TenantMigrationFile[],
) => Promise<DryRunResult>;

/**
 * Crea el ensayador real (ADR 0015, pieza 3): corre las migraciones pendientes
 * dentro de una transacción que siempre termina en `ROLLBACK`.
 * @param directUrl DIRECT_URL: conexión de sesión, nunca el pooler de transacciones.
 */
export function createTenantDryRunner(directUrl: string): TenantDryRunner {
  return async (schemaName, pending) => {
    // Se valida antes de armar el SQL: con la regex no puede traer comillas ni espacios.
    assertTenantSchemaName(schemaName);
    const quotedSchema = `"${schemaName}"`;
    const skipped: string[] = [];
    // Conexión propia y de un solo uso: no es la del pool de la API.
    const client = new Client({ connectionString: directUrl });
    let currentMigration: string | null = null;
    try {
      await client.connect();
      await client.query('BEGIN');
      // Un colegio nuevo todavía no tiene schema; se crea dentro de la transacción
      // y el ROLLBACK lo deshace.
      await client.query(`CREATE SCHEMA IF NOT EXISTS ${quotedSchema}`);
      // Aquí sí se puede usar SET search_path: la regla es no hacerlo en una
      // conexión compartida, y esta es nuestra, de un solo uso. Además es LOCAL,
      // así que muere con el ROLLBACK y no se le pega a nadie más.
      await client.query(`SET LOCAL search_path TO ${quotedSchema}`);
      for (const migration of pending) {
        // Lo que Postgres no deja correr en una transacción (CREATE INDEX CONCURRENTLY)
        // no se puede ensayar; se avisa en el reporte y se aplica directo después.
        if (checkTenantMigrationSql(migration.sql) === 'NO_TRANSACTION') {
          skipped.push(migration.name);
          continue;
        }
        currentMigration = migration.name;
        await client.query(migration.sql);
      }
      return { failedMigration: null, error: null, skipped };
    } catch (failure) {
      return {
        failedMigration: currentMigration,
        error: summarizeMigrationError(failure),
        skipped,
      };
    } finally {
      // Siempre se deshace, haya pasado o fallado: el ensayo no guarda nada.
      await client.query('ROLLBACK').catch(() => undefined);
      await client.end().catch(() => undefined);
    }
  };
}
