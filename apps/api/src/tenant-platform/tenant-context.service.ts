import { Injectable } from '@nestjs/common';
import { Role } from '@nexoedu/shared';
import type { RequestContextData } from '../common/context/request-context';
import { TENANT_SCHEMA_PATTERN } from './migrations/tenant-migration.rules';
import { TenantContextRepository } from './tenant-context.repository';

type TenantContext = NonNullable<RequestContextData['tenant']>;
type RequestUser = NonNullable<RequestContextData['user']>;
type CachedTenant = { tenant: TenantContext; role: Role; expiresAt: number };

const CACHE_TTL_MS = 30_000;
const CACHE_MAX_ENTRIES = 1_000;

/** Resuelve el colegio a partir de la membresía activa y conserva los resultados válidos por 30 s. */
@Injectable()
export class TenantContextService {
  private readonly cache = new Map<string, CachedTenant>();

  constructor(private readonly repository: TenantContextRepository) {}

  /** Devuelve el colegio de una sesión vigente, o null si no tiene acceso. Propaga fallos de Core. */
  async resolve(user: RequestUser): Promise<TenantContext | null> {
    if (user.role === Role.SUPER_ADMIN) return null;

    const entry = await this.findTenant(user.id);
    // Si cambió la membresía, la persona debe renovar sus claims antes de usar el nuevo colegio o rol.
    if (!entry || entry.tenant.id !== user.tenantId || entry.role !== user.role) return null;
    return { ...entry.tenant };
  }

  /**
   * Olvida lo guardado de una cuenta cuya membresía acaba de cerrarse, para que
   * pierda el acceso ya y no cuando venza la caché. Solo limpia este proceso: si
   * hay varias copias de la API, las demás tardan hasta 30 s.
   */
  forget(userId: string): void {
    this.cache.delete(userId);
  }

  private async findTenant(userId: string): Promise<CachedTenant | null> {
    const now = Date.now();
    const cached = this.cache.get(userId);
    if (cached && cached.expiresAt > now) return cached;
    this.cache.delete(userId);

    const membership = await this.repository.findActiveMembership(userId);
    if (
      !membership ||
      membership.tenant.status !== 'ACTIVE' ||
      !TENANT_SCHEMA_PATTERN.test(membership.tenant.schemaName)
    ) {
      return null;
    }

    const entry: CachedTenant = {
      tenant: {
        id: membership.tenant.id,
        schemaName: membership.tenant.schemaName,
        accessMode: 'NORMAL',
      },
      role: membership.role,
      expiresAt: now + CACHE_TTL_MS,
    };
    if (this.cache.size >= CACHE_MAX_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(userId, entry);
    return entry;
  }
}
