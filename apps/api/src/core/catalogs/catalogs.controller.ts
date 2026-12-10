import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';
import { CatalogsResponseDto } from './dto/catalogs-response.dto';

/** Catálogos para llenar los selects del front (documento, género, grado, localidad, barrio). */
@ApiTags('catalogs')
@Controller('catalogs')
export class CatalogsController {
  constructor(private readonly catalogs: CatalogService) {}

  /** GET /catalogs: todos los catálogos activos en una sola respuesta. */
  // TODO(T1.4): marcar con @Public() cuando lleguen los guards (en S0 todo es público).
  @Get()
  @ApiOperation({ summary: 'Lista todos los catálogos activos' })
  @ApiOkResponse({ type: CatalogsResponseDto })
  getAll(): Promise<CatalogsResponseDto> {
    return this.catalogs.getAll();
  }
}
