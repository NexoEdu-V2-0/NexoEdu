import { ApiPropertyOptional } from '@nestjs/swagger';
import { IMPORT_TEMPLATE_FORMATS, type ImportTemplateFormat } from '@nexoedu/shared';
import { IsIn, IsOptional } from 'class-validator';

/** Query de `GET /imports/template`: el formato de la plantilla (xlsx por defecto). */
export class TemplateQueryDto {
  @ApiPropertyOptional({
    enum: IMPORT_TEMPLATE_FORMATS,
    enumName: 'ImportTemplateFormat',
    default: 'xlsx',
    description: 'Formato del archivo de la plantilla.',
  })
  @IsOptional()
  @IsIn(IMPORT_TEMPLATE_FORMATS, { message: 'El formato debe ser xlsx o csv.' })
  format: ImportTemplateFormat = 'xlsx';
}
