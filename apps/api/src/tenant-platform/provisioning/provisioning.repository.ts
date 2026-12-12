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
