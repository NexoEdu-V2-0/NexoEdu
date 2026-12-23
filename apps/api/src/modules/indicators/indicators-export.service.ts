import { Injectable } from '@nestjs/common';
import type { DistrictIndicatorsQuery, IndicatorsQuery } from '@nexoedu/shared';
import { CatalogService } from '../../core/catalogs/catalog.service';
import { buildDistrictIndicatorsCsv, buildSchoolIndicatorsCsv } from './indicators-csv.rules';
import { IndicatorsService } from './indicators.service';

/** Marca para que Excel lea el archivo como UTF-8 y no dañe las tildes. */
const UTF8_BOM = '\uFEFF';

/** Archivo listo para descargar. */
export interface IndicatorsCsvFile {
  content: string;
  fileName: string;
}

/**
 * Exporta los tableros a CSV (HU-57). Los números salen de `IndicatorsService`,
 * así el archivo dice siempre lo mismo que la pantalla.
 */
@Injectable()
export class IndicatorsExportService {
  constructor(
    private readonly indicators: IndicatorsService,
    private readonly catalogs: CatalogService,
  ) {}

  /**
   * CSV del tablero del colegio de la sesión.
   * @param query el mismo rango de fechas del tablero.
   * @returns el archivo.
   * @throws BadRequestException (400) si el rango no es válido.
   */
  async schoolCsv(query: IndicatorsQuery): Promise<IndicatorsCsvFile> {
    const data = await this.indicators.school(query);
    const content = buildSchoolIndicatorsCsv(data, await this.catalogs.getAll());
    return { content: UTF8_BOM + content, fileName: `indicadores-colegio-${data.to}.csv` };
  }

  /**
   * CSV del tablero distrital, con los conteos pequeños ocultos.
   * @param query los mismos filtros del tablero.
   * @returns el archivo.
   * @throws BadRequestException (400) si el rango no es válido.
   * @throws NotFoundException (404) si la campaña distrital no existe.
   */
  async districtCsv(query: DistrictIndicatorsQuery): Promise<IndicatorsCsvFile> {
    const data = await this.indicators.district(query);
    const content = buildDistrictIndicatorsCsv(data, await this.catalogs.getAll());
    return { content: UTF8_BOM + content, fileName: `indicadores-distrito-${data.to}.csv` };
  }
}
