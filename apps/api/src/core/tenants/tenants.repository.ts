import { Injectable } from '@nestjs/common';
import type { TenantStatus } from '@nexoedu/shared';
import type { Prisma } from '../../generated/core/client';
import { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import { CorePrismaService } from '../prisma/core-prisma.service';
import type { TenantSort, TenantWithDetail, TenantWithLocality } from './tenants.rules';

/** Datos que se guardan al dar de alta un colegio con su primer admin. */
export interface NewTenantWithAdmin {
  name: string;
  daneCode: string;
  slug: string;
  schemaName: string;
  neighborhoodId: number;
  adminEmail: string;
}

/** Lo que se pide de cada colegio para armar el `TenantSummary`. */
const SUMMARY_SELECT = {
  id: true,
  name: true,
  daneCode: true,
  status: true,
  createdAt: true,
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

  /** Colegio con sus admins activos y los datos de su schema; null si no existe. */
  findDetail(id: string): Promise<TenantWithDetail | null> {
    return this.prisma.tenant.findUnique({
      where: { id },
      select: {
        ...SUMMARY_SELECT,
        schemaName: true,
        schemaVersion: true,
        provisioningError: true,
        memberships: {
          where: { role: 'INSTITUTION_ADMIN', status: 'ACTIVE' },
          select: { user: { select: { id: true, email: true, status: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  /** Cuenta los estudiantes en el schema del colegio. */
  countStudents(schemaName: string): Promise<number> {
    // forSchema y no forCurrentTenant: el superadmin no tiene colegio en la
    // petición, y el schema sale de public.tenants, nunca del cliente.
    return this.tenantDb.forSchema(schemaName).student.count();
  }
}
