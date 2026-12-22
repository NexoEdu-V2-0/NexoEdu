import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/tenant/client';
import type { CorePrismaService } from '../../core/prisma/core-prisma.service';
import { tenantSql } from '../tenant-sql';

/** Colegio tal como lo necesita el provisioning. */
export interface TenantToProvision {
  id: string;
  name: string;
  schemaName: string;
  status: 'PROVISIONING' | 'ACTIVE' | 'ERROR' | 'INACTIVE';
}

/** Primer administrador del colegio, el que recibe la invitación. */
export interface AdminToInvite {
  id: string;
  email: string;
  status: 'PENDING_ACTIVATION' | 'ACTIVE' | 'DISABLED';
}

/**
 * Acceso a la base para el provisioning. Solo consultas y escrituras, sin reglas.
 *
 * Recibe DIRECT_URL porque crear un schema es DDL y contratos.md §9 lo manda
 * por la conexión de las migraciones (desde S2 será otro rol de base, HU-73).
 */
export class ProvisioningRepository {
  constructor(
    private readonly db: CorePrismaService,
    private readonly directUrl: string,
  ) {}

  /** Busca el colegio; null si no existe. */
  findTenant(id: string): Promise<TenantToProvision | null> {
    return this.db.tenant.findUnique({
      where: { id },
      select: { id: true, name: true, schemaName: true, status: true },
    });
  }

  /** El administrador más antiguo con membresía activa en el colegio. */
  async findFirstAdmin(tenantId: string): Promise<AdminToInvite | null> {
    const membership = await this.db.tenantMembership.findFirst({
      where: { tenantId, role: 'INSTITUTION_ADMIN', status: 'ACTIVE' },
      orderBy: { startedAt: 'asc' },
      select: { user: { select: { id: true, email: true, status: true } } },
    });
    return membership?.user ?? null;
  }

  /**
   * `CREATE SCHEMA IF NOT EXISTS`: si ya existe no hace nada, por eso el
   * reintento puede volver a pasar por aquí.
   *
   * Abre una conexión corta con DIRECT_URL y la cierra al terminar: es una
   * sola sentencia por colegio nuevo, no vale la pena dejar un pool abierto.
   * @throws Error si el nombre no cumple la regex (antes de tocar la base).
   */
  async createSchema(schemaName: string): Promise<void> {
    // tenantSql valida el nombre y lo pone entre comillas; si es inválido lanza
    // aquí, antes de abrir la conexión.
    const schema = tenantSql(schemaName);
    const client = new PrismaClient({
      adapter: new PrismaPg({ connectionString: this.directUrl, max: 1 }),
    });
    try {
      await client.$executeRaw`CREATE SCHEMA IF NOT EXISTS ${schema}`;
    } finally {
      await client.$disconnect();
    }
  }

  /**
   * Deja que el rol de la API (`nexoedu_runtime`, HU-73) y el de respaldo
   * (`nexoedu_backup`, HU-65) entren al schema del colegio.
   *
   * Solo hace falta `USAGE` en el schema: los permisos sobre las tablas llegan
   * solos por los `ALTER DEFAULT PRIVILEGES` de `prisma/sql/roles.sql`. Lo único
   * que se corrige aquí es lo que esos permisos por defecto dejan de más hasta
   * el próximo `roles.sql`: la API no debe tocar `_prisma_migrations` ni editar
   * las tablas de solo-agregar (`consent_records`, Ley 1581).
   *
   * Si los roles no existen (local o pruebas sin `roles.sql`) no hace nada: la API
   * usa entonces el mismo rol que migra y no hay nada que conceder. Sin esta
   * revisión, el GRANT fallaría y ningún colegio podría crearse en esos entornos.
   * Usa una conexión corta con DIRECT_URL, igual que `createSchema`, porque
   * dar permisos es de quien migra.
   * @throws Error si el nombre no cumple la regex (antes de tocar la base).
   */
  async grantRuntimeAccess(schemaName: string): Promise<void> {
    const schema = tenantSql(schemaName);
    const client = new PrismaClient({
      adapter: new PrismaPg({ connectionString: this.directUrl, max: 1 }),
    });
    try {
      const roles = await client.$queryRaw<{ rolname: string }[]>`
        SELECT rolname::text FROM pg_roles WHERE rolname IN ('nexoedu_runtime', 'nexoedu_backup')`;
      const exists = (name: string) => roles.some((role) => role.rolname === name);

      // Sin USAGE en el schema, el respaldo de la base fallaría con cada colegio nuevo
      // hasta el siguiente despliegue (las tablas ya le llegan por privilegios por defecto).
      if (exists('nexoedu_backup')) {
        await client.$executeRaw`GRANT USAGE ON SCHEMA ${schema} TO nexoedu_backup`;
      }
      if (!exists('nexoedu_runtime')) return;

      await client.$executeRaw`GRANT USAGE ON SCHEMA ${schema} TO nexoedu_runtime`;

      // to_regclass devuelve NULL si la tabla no existe todavía (por ejemplo,
      // consent_records antes de la migración de HU-31).
      const migrations = await client.$queryRaw<{ found: boolean }[]>`
        SELECT to_regclass(${`${schemaName}._prisma_migrations`}) IS NOT NULL AS found`;
      if (migrations[0]?.found) {
        await client.$executeRaw`REVOKE ALL ON TABLE ${schema}."_prisma_migrations" FROM nexoedu_runtime`;
      }
      const consents = await client.$queryRaw<{ found: boolean }[]>`
        SELECT to_regclass(${`${schemaName}.consent_records`}) IS NOT NULL AS found`;
      if (consents[0]?.found) {
        await client.$executeRaw`REVOKE UPDATE, DELETE, TRUNCATE ON TABLE ${schema}."consent_records" FROM nexoedu_runtime`;
      }
    } finally {
      await client.$disconnect();
    }
  }

  /** Deja el colegio listo para usarse y limpia el error anterior. */
  async markActive(id: string): Promise<void> {
    await this.db.tenant.update({
      where: { id },
      data: { status: 'ACTIVE', provisioningError: null },
    });
  }

  /** Marca el colegio con ERROR y un mensaje corto para el superadmin. */
  async markError(id: string, message: string): Promise<void> {
    await this.db.tenant.update({
      where: { id },
      data: { status: 'ERROR', provisioningError: message },
    });
  }
}
