import { Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { TemplateQueryDto } from './dto/template-query.dto';
import { ImportsService } from './imports.service';

/** Carga masiva de estudiantes del colegio del administrador. */
@ApiTags('imports')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Solo el administrador de un colegio activo.' })
@Roles(Role.INSTITUTION_ADMIN)
@TenantScoped()
@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  /** Descarga la plantilla oficial en Excel o CSV. */
  @Get('template')
  @ApiOperation({ summary: 'Descargar la plantilla oficial de carga masiva (xlsx o csv)' })
  @ApiProduces(
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv; charset=utf-8',
  )
  @ApiOkResponse({ description: 'Archivo de la plantilla.' })
  @ApiBadRequestResponse({ description: 'Formato distinto de xlsx o csv.' })
  // Es una ruta con sesión: que ningún proxy ni navegador compartido guarde el archivo.
  @Header('Cache-Control', 'no-store')
  async template(@Query() query: TemplateQueryDto): Promise<StreamableFile> {
    const file = await this.imports.getTemplate(query.format);
    return new StreamableFile(file.buffer, {
      type: file.contentType,
      disposition: `attachment; filename="${file.fileName}"`,
    });
  }
}
