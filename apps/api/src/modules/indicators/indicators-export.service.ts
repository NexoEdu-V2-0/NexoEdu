import { Injectable } from '@nestjs/common';
import type { DistrictIndicatorsQuery, IndicatorsQuery } from '@nexoedu/shared';
import { buildXlsxSheet } from '../../common/utils/xlsx-sheet';
import { CatalogService } from '../../core/catalogs/catalog.service';
import {
  buildDistrictIndicatorsRows,
  buildSchoolIndicatorsRows,
  INDICATORS_HEADERS,
} from './indicators-export.rules';
import { IndicatorsService } from './indicators.service';

/** Archivo listo para descargar. */
export interface IndicatorsXlsxFile {
  content: Buffer;
  fileName: string;
}

/**
 * Exporta los tableros a Excel (HU-57). Los números salen de `IndicatorsService`,
 * así el archivo dice siempre lo mismo que la pantalla.
 */
@Injectable()
export class IndicatorsExportService {
  constructor(
    private readonly indicators: IndicatorsService,
    private readonly catalogs: CatalogService,
  ) {}

  /**
   * Excel del tablero del colegio de la sesión.
   * @param query el mismo rango de fechas del tablero.
   * @returns el archivo.
   * @throws BadRequestException (400) si el rango no es válido.
   */
  async schoolXlsx(query: IndicatorsQuery): Promise<IndicatorsXlsxFile> {
    const data = await this.indicators.school(query);
    const rows = buildSchoolIndicatorsRows(data, await this.catalogs.getAll());
    return {
      content: await buildXlsxSheet('Indicadores', INDICATORS_HEADERS, rows),
      fileName: `indicadores-institucion-${data.to}.xlsx`,
    };
  }

  /**
   * Excel del tablero distrital, con los conteos pequeños ocultos.
   * @param query los mismos filtros del tablero.
   * @returns el archivo.
   * @throws BadRequestException (400) si el rango no es válido.
   * @throws NotFoundException (404) si la campaña distrital no existe.
   */
  async districtXlsx(query: DistrictIndicatorsQuery): Promise<IndicatorsXlsxFile> {
    const data = await this.indicators.district(query);
    const rows = buildDistrictIndicatorsRows(data, await this.catalogs.getAll());
    return {
      content: await buildXlsxSheet('Indicadores', INDICATORS_HEADERS, rows),
      fileName: `indicadores-distrito-${data.to}.xlsx`,
    };
  }
}
