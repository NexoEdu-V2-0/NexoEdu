import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { CatalogService } from './catalog.service';
import { CatalogsResponseDto } from './dto/catalogs-response.dto';

/** Catálogos para llenar los selects del front (documento, género, grado, localidad, barrio). */
@ApiTags('Catálogos')
@Controller('catalogs')
export class CatalogsController {
  constructor(private readonly catalogs: CatalogService) {}

  /** GET /catalogs: todos los catálogos activos en una sola respuesta. */
  @Public()
  @Get()
  @ApiOperation({
    summary: 'Lista todos los catálogos activos',
    description:
      '**Rol:** Pública\n\nDevuelve en una sola respuesta los catálogos para los formularios: documentos, géneros, grados, localidades y barrios.',
  })
  @ApiOkResponse({ type: CatalogsResponseDto })
  getAll(): Promise<CatalogsResponseDto> {
    return this.catalogs.getAll();
  }
}
