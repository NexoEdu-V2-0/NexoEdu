import { Injectable } from '@nestjs/common';
import type { TenantAdmin, TenantStatus, UpdateTenantRequest, UserStatus } from '@nexoedu/shared';
import type { Prisma } from '../../generated/core/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import { CorePrismaService } from '../prisma/core-prisma.service';
import type {
  MySchoolRow,
  TenantSort,
  TenantWithDetail,
  TenantWithLocality,
} from './tenants.rules';

/** Datos que se guardan al dar de alta un colegio con su primer admin. */
export interface NewTenantWithAdmin {
  name: string;
  daneCode: string;
  slug: string;
  schemaName: string;
  neighborhoodId: number;
  principalName?: string;
  adminEmail: string;
}

/** Lo que se pide de cada colegio para armar el `TenantSummary`. */
const SUMMARY_SELECT = {
  id: true,
  name: true,
  daneCode: true,
  status: true,
  createdAt: true,
  logoKey: true,
  neighborhood: { select: { locality: { select: { id: true, name: true } } } },
} as const;

/** Filtros y página que pide la lista de colegios. */
export interface TenantPageFilter {
  skip: number;
  take: number;
  search?: string;
  status?: TenantStatus;
  localityId?: number;
  sort: TenantSort;
}

/** Cómo se relaciona una cuenta con un colegio, para decidir qué se le puede hacer. */
export interface AdminRelation {
  id: string;
  email: string;
  status: UserStatus;
  /** Si ya eligió contraseña, es decir, si alguna vez activó su cuenta. */
  hasPassword: boolean;
  /** Tiene membresía INSTITUTION_ADMIN activa en este colegio. */
  hasActiveHere: boolean;
  /** Tiene una membresía activa en otro colegio. */
  hasActiveElsewhere: boolean;
}

/** Acceso a `public.tenants` para el superadmin. Solo consultas, sin reglas. */
@Injectable()
export class TenantsRepository {
  constructor(
    private readonly prisma: CorePrismaService,
    private readonly tenantDb: TenantPrismaFactory,
  ) {}

  /** Indica si ya hay un colegio con ese código DANE. */
  async daneCodeExists(daneCode: string): Promise<boolean> {
    return (await this.prisma.tenant.count({ where: { daneCode } })) > 0;
  }

  /** Indica si ya hay una cuenta con ese correo (ya normalizado). */
  async emailExists(email: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { email } })) > 0;
  }

  /**
   * Crea el colegio (PROVISIONING), la cuenta del admin (PENDING_ACTIVATION) y
   * su membresía INSTITUTION_ADMIN en una sola transacción: o quedan los tres
   * o ninguno, así no hay colegios sin admin ni admins sin colegio.
   * @throws el error P2002 de Prisma si el DANE o el correo se repiten (409).
   */
  createWithAdmin(data: NewTenantWithAdmin): Promise<TenantWithLocality> {
    return this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: data.name,
          daneCode: data.daneCode,
          slug: data.slug,
          schemaName: data.schemaName,
          neighborhoodId: data.neighborhoodId,
          principalName: data.principalName,
          status: 'PROVISIONING',
        },
        select: SUMMARY_SELECT,
      });
      const admin = await tx.user.create({
        data: { email: data.adminEmail, status: 'PENDING_ACTIVATION' },
        select: { id: true },
      });
      await tx.tenantMembership.create({
        data: { userId: admin.id, tenantId: tenant.id, role: 'INSTITUTION_ADMIN' },
      });
      return tenant;
    });
  }

  /** Busca un colegio con su localidad; null si no existe. */
  findSummary(id: string): Promise<TenantWithLocality | null> {
    return this.prisma.tenant.findUnique({ where: { id }, select: SUMMARY_SELECT });
  }

  /**
   * Vuelve a poner el colegio en PROVISIONING, solo si estaba en ERROR o
   * PROVISIONING. Es un UPDATE condicionado: si otro proceso ya lo activó,
   * no lo toca.
   * @returns el colegio actualizado, o null si no estaba en un estado reintentable.
   */
  async restartProvisioning(id: string): Promise<TenantWithLocality | null> {
    const updated = await this.prisma.tenant.updateMany({
      where: { id, status: { in: ['ERROR', 'PROVISIONING'] } },
      data: { status: 'PROVISIONING', provisioningError: null },
    });
    return updated.count === 1 ? this.findSummary(id) : null;
  }

  /** Guarda los datos editables del colegio; solo toca los campos que vengan. */
  async update(id: string, data: UpdateTenantRequest): Promise<void> {
    await this.prisma.tenant.update({ where: { id }, data, select: { id: true } });
  }

  /**
   * Pasa el colegio de ACTIVE a INACTIVE y, en la misma transacción, revoca las
   * sesiones de quienes tienen membresía activa en él: o queda todo o nada. Las
   * membresías y los datos no se tocan, para que al reactivarlo todo siga igual.
   * @returns false si ya no estaba en ACTIVE (otra petición se adelantó).
   */
  deactivate(id: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.tenant.updateMany({
        where: { id, status: 'ACTIVE' },
        data: { status: 'INACTIVE' },
      });
      if (updated.count !== 1) return false;
      await tx.refreshToken.updateMany({
        where: {
          revokedAt: null,
          user: {
            isSuperAdmin: false,
            memberships: { some: { tenantId: id, status: 'ACTIVE' } },
          },
        },
        data: { revokedAt: new Date() },
      });
      return true;
    });
  }

  /**
   * Pasa el colegio de INACTIVE a ACTIVE. Las sesiones revocadas no vuelven:
   * cada quien inicia sesión otra vez.
   * @returns false si ya no estaba en INACTIVE.
   */
  async activate(id: string): Promise<boolean> {
    const updated = await this.prisma.tenant.updateMany({
      where: { id, status: 'INACTIVE' },
      data: { status: 'ACTIVE' },
    });
    return updated.count === 1;
  }

  /**
   * Una página de colegios y el total con los mismos filtros. Las dos consultas
   * van en una transacción para que el total cuadre con la página.
   */
  async findPage(
    filter: TenantPageFilter,
  ): Promise<{ items: TenantWithLocality[]; total: number }> {
    const where: Prisma.TenantWhereInput = {
      status: filter.status,
      // La localidad no está en tenants: se llega a ella por el barrio.
      neighborhood: filter.localityId ? { localityId: filter.localityId } : undefined,
      OR: filter.search
        ? [
            { name: { contains: filter.search, mode: 'insensitive' } },
            { daneCode: { startsWith: filter.search } },
          ]
        : undefined,
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.tenant.findMany({
        where,
        select: SUMMARY_SELECT,
        // El id desempata: sin él, dos colegios con el mismo nombre podrían
        // saltar de una página a otra entre peticiones.
        orderBy: [{ [filter.sort.field]: filter.sort.direction }, { id: 'asc' }],
        skip: filter.skip,
        take: filter.take,
      }),
      this.prisma.tenant.count({ where }),
    ]);
    return { items, total };
  }

  /**
   * Colegio con sus admins y los datos de su schema; null si no existe.
   * Trae a los admins activos y también a los desactivados (membresía cerrada
   * con `DEACTIVATED` y cuenta `DISABLED`), para que el superadmin pueda
   * reactivarlos. Un admin desactivado y reactivado varias veces deja varias
   * filas: `toTenantDetail` las junta por usuario.
   */
  findDetail(id: string): Promise<TenantWithDetail | null> {
    return this.prisma.tenant.findUnique({
      where: { id },
      select: {
        ...SUMMARY_SELECT,
        // El detalle también muestra el barrio, no solo la localidad.
        neighborhood: {
          select: { id: true, name: true, locality: { select: { id: true, name: true } } },
        },
        principalName: true,
        address: true,
        phone: true,
        email: true,
        website: true,
        schemaName: true,
        schemaVersion: true,
        provisioningError: true,
        memberships: {
          where: {
            role: 'INSTITUTION_ADMIN',
            OR: [{ status: 'ACTIVE' }, { endReason: 'DEACTIVATED', user: { status: 'DISABLED' } }],
          },
          select: { user: { select: { id: true, email: true, status: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  /**
   * Crea la cuenta (PENDING_ACTIVATION) y su membresía INSTITUTION_ADMIN en una
   * sola transacción, así no queda una cuenta sin colegio.
   * @throws el error P2002 de Prisma si el correo se repite en una carrera (409).
   */
  createAdmin(tenantId: string, email: string): Promise<TenantAdmin> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email, status: 'PENDING_ACTIVATION' },
        select: { id: true, email: true, status: true },
      });
      await tx.tenantMembership.create({
        data: { userId: user.id, tenantId, role: 'INSTITUTION_ADMIN' },
      });
      return user;
    });
  }

  /**
   * Busca a un usuario que es o fue admin de este colegio. Las cuentas de
   * superadmin nunca cuentan, aunque tuvieran una membresía.
   * @returns null si no es ni fue admin de ese colegio.
   */
  async findAdminRelation(tenantId: string, userId: string): Promise<AdminRelation | null> {
    const user = await this.prisma.user.findFirst({
      where: {
        id: userId,
        isSuperAdmin: false,
        memberships: { some: { tenantId, role: 'INSTITUTION_ADMIN' } },
      },
      select: {
        id: true,
        email: true,
        status: true,
        passwordHash: true,
        memberships: {
          where: { status: 'ACTIVE' },
          select: { tenantId: true, role: true },
        },
      },
    });
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      status: user.status,
      hasPassword: user.passwordHash !== null,
      hasActiveHere: user.memberships.some(
        (m) => m.tenantId === tenantId && m.role === 'INSTITUTION_ADMIN',
      ),
      hasActiveElsewhere: user.memberships.some((m) => m.tenantId !== tenantId),
    };
  }

  /**
   * Desactiva al admin en una sola transacción: cierra su membresía, deshabilita
   * la cuenta, revoca sus sesiones y cierra sus enlaces de activación.
   * Se hace aquí y no con los servicios de auth porque auth no exporta un
   * "revocar todo" y queremos que sea atómico: o queda todo cerrado o nada,
   * nunca una cuenta deshabilitada que todavía pueda refrescar su sesión.
   */
  async deactivateAdmin(tenantId: string, userId: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.tenantMembership.updateMany({
        where: { tenantId, userId, role: 'INSTITUTION_ADMIN', status: 'ACTIVE' },
        data: { status: 'DISABLED', endedAt: now, endReason: 'DEACTIVATED' },
      }),
      this.prisma.user.update({ where: { id: userId }, data: { status: 'DISABLED' } }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      }),
      // Igual que OneTimeTokenRepository.closeAll: "cerrar" es marcarlo usado.
      this.prisma.oneTimeToken.updateMany({
        where: { userId, purpose: 'ACTIVATION', usedAt: null },
        data: { usedAt: now },
      }),
    ]);
  }

  /**
   * Reactiva al admin: abre una membresía nueva (la anterior se queda como
   * historial) y deja la cuenta en el estado indicado.
   * @throws el error P2002 de Prisma si ya tiene otra membresía activa (409).
   */
  async reactivateAdmin(
    tenantId: string,
    userId: string,
    status: 'ACTIVE' | 'PENDING_ACTIVATION',
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.tenantMembership.create({
        data: { userId, tenantId, role: 'INSTITUTION_ADMIN' },
      }),
      this.prisma.user.update({ where: { id: userId }, data: { status } }),
    ]);
  }

  /** Datos de contacto del colegio y la clave de su logo; null si no existe. */
  findSchoolInfo(tenantId: string): Promise<MySchoolRow | null> {
    // Se piden campo por campo: también lo consulta un estudiante y no debe colarse nada interno.
    return this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        principalName: true,
        address: true,
        phone: true,
        email: true,
        website: true,
        logoKey: true,
        daneCode: true,
        status: true,
        createdAt: true,
        neighborhood: {
          select: { id: true, name: true, locality: { select: { id: true, name: true } } },
        },
      },
    });
  }

  /** Clave del logo del colegio; null si no tiene. */
  async findLogoKey(tenantId: string): Promise<string | null> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { logoKey: true },
    });
    return tenant?.logoKey ?? null;
  }

  /** Guarda la clave del logo nuevo. */
  async updateLogoKey(tenantId: string, logoKey: string): Promise<void> {
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { logoKey },
      select: { id: true },
    });
  }

  /** Cuenta los estudiantes en el schema del colegio. */
  countStudents(schemaName: string): Promise<number> {
    // forSchema y no forCurrentTenant: el superadmin no tiene colegio en la
    // petición, y el schema sale de public.tenants, nunca del cliente.
    return this.tenantDb.forSchema(schemaName).student.count();
  }
}
