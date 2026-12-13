import { Injectable } from '@nestjs/common';
import type { ImportTemplateFormat } from '@nexoedu/shared';
import { CatalogService } from '../../core/catalogs/catalog.service';
import { buildCsvTemplate, buildXlsxTemplate } from './template.builder';

/** Archivo listo para descargar. */
export interface TemplateFile {
  buffer: Buffer;
  fileName: string;
  contentType: string;
}

/** Tipo de contenido de cada formato de plantilla. */
const CONTENT_TYPES: Record<ImportTemplateFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv; charset=utf-8',
};

/** Carga masiva de estudiantes. Por ahora solo entrega la plantilla (HU-36). */
@Injectable()
export class ImportsService {
  constructor(private readonly catalogs: CatalogService) {}

  /**
   * Genera la plantilla oficial de carga masiva.
   * @param format `xlsx` (con listas desplegables) o `csv` (solo encabezados).
   * @returns El archivo, su nombre y su tipo de contenido.
   */
  async getTemplate(format: ImportTemplateFormat): Promise<TemplateFile> {
    const buffer =
      format === 'csv' ? buildCsvTemplate() : await buildXlsxTemplate(await this.catalogs.getAll());
    return {
      buffer,
      fileName: `plantilla-estudiantes.${format}`,
      contentType: CONTENT_TYPES[format],
    };
  }
}
