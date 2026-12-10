import { BadRequestException, Injectable } from '@nestjs/common';
import { ErrorCode, type CatalogsResponse } from '@nexoedu/shared';
import { CatalogsRepository } from './catalogs.repository';
import { findCatalogErrors, type CatalogCodes } from './catalogs.rules';

/**
 * Catálogos de referencia (tipos de documento, géneros, grados, localidades y
 * barrios). Lo usan el endpoint `GET /catalogs` y, desde S1/S2, los módulos de
 * colegios, estudiantes y carga masiva para validar códigos.
 */
@Injectable()
export class CatalogService {
  // Los catálogos casi nunca cambian (solo con el seed, que va seguido de un
  // despliegue), así que los guardamos en memoria la primera vez y listo.
  // Guardamos la promesa y no el resultado para que dos peticiones al mismo
  // tiempo no vayan las dos a la base.
  private cache: Promise<CatalogsResponse> | null = null;

  constructor(private readonly repository: CatalogsRepository) {}

  /**
   * Devuelve todos los catálogos activos (cacheados en memoria).
   * @returns Los cinco catálogos.
   */
  getAll(): Promise<CatalogsResponse> {
    if (!this.cache) {
      this.cache = this.repository.findAllActive().catch((error: unknown) => {
        // Si la base falló, no dejamos el error guardado: el siguiente intento vuelve a consultar.
        this.cache = null;
        throw error;
      });
    }
    return this.cache;
  }

  /**
   * Verifica que los códigos existan y que el barrio sea de la localidad.
   * @param codes Códigos a revisar (solo se revisan los que vengan).
   * @throws BadRequestException (400, `VALIDATION_FAILED`) con el detalle por campo.
   */
  async assertValid(codes: CatalogCodes): Promise<void> {
    const errors = findCatalogErrors(await this.getAll(), codes);
    if (errors.length > 0) {
      // TODO(T1.2): el filtro global de errores completa este cuerpo con correlationId.
      throw new BadRequestException({
        statusCode: 400,
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Hay datos que no coinciden con los catálogos.',
        details: errors,
      });
    }
  }
}
