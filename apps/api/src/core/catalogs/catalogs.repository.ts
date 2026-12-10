import { Injectable } from '@nestjs/common';
import type { CatalogsResponse } from '@nexoedu/shared';
import { CorePrismaService } from '../prisma/core-prisma.service';

/**
 * Acceso a las tablas de catálogos del schema `public`. Solo lee: los
 * catálogos se cargan con `pnpm --filter api db:seed`, no desde la API.
 */
@Injectable()
export class CatalogsRepository {
  constructor(private readonly prisma: CorePrismaService) {}

  /**
   * Trae todos los catálogos activos, ya ordenados como se muestran en pantalla.
   * @returns Los cinco catálogos con la forma de la respuesta de `GET /catalogs`.
   */
  async findAllActive(): Promise<CatalogsResponse> {
    // Los "select" dejan fuera is_active y cualquier columna que no deba salir en la API.
    const [documentTypes, genders, grades, localities, neighborhoods] = await Promise.all([
      this.prisma.documentType.findMany({
        where: { isActive: true },
        select: { code: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.gender.findMany({
        where: { isActive: true },
        select: { code: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.grade.findMany({
        where: { isActive: true },
        select: { code: true, name: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.locality.findMany({
        where: { isActive: true },
        select: { id: true, code: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.neighborhood.findMany({
        where: { isActive: true },
        select: { id: true, localityId: true, name: true, code: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    return { documentTypes, genders, grades, localities, neighborhoods };
  }
}
