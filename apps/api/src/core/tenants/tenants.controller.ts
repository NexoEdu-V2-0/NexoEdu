import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type PageResult, type TenantDetail, type TenantSummary } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { ListTenantsQueryDto } from './dto/list-tenants-query.dto';
import { TenantDetailDto, TenantPageDto } from './dto/tenant-detail.dto';
import { TenantSummaryDto } from './dto/tenant-summary.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { TenantsService } from './tenants.service';

/** Gestión de colegios. Todo es solo para el superadmin. */
@ApiTags('Colegios')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Solo el superadmin puede gestionar colegios.' })
@Roles(Role.SUPER_ADMIN)
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  /** Registra el colegio y empieza a prepararlo. Responde antes de que termine. */
  @Post()
  @HttpCode(202)
  @ApiOperation({
    summary: 'Registrar un colegio',
    description:
      'Crea el colegio en estado PROVISIONING y a su administrador. La preparación (schema, tablas e invitación) sigue en segundo plano.',
  })
  @ApiAcceptedResponse({ type: TenantSummaryDto })
  @ApiBadRequestResponse({ description: 'Datos inválidos o barrio inexistente.' })
  @ApiConflictResponse({ description: 'El código DANE o el correo ya están registrados.' })
  create(@Body() input: CreateTenantDto): Promise<TenantSummary> {
    return this.tenants.create(input);
  }

  /** Vuelve a intentar la preparación de un colegio que quedó en ERROR. */
  @Post(':id/retry-provisioning')
  @HttpCode(202)
  @ApiOperation({ summary: 'Reintentar la preparación de un colegio' })
  @ApiAcceptedResponse({ type: TenantSummaryDto })
  @ApiNotFoundResponse({ description: 'El colegio no existe.' })
  @ApiConflictResponse({ description: 'El colegio ya está listo o se está preparando.' })
  retryProvisioning(@Param('id', ParseUUIDPipe) id: string): Promise<TenantSummary> {
    return this.tenants.retryProvisioning(id);
  }

  /** Lista de colegios con búsqueda, filtros y paginación en el servidor. */
  @Get()
  @ApiOperation({
    summary: 'Listar colegios',
    description:
      'Página de colegios. `search` busca en el nombre o el inicio del DANE; `sort` acepta `campo` o `-campo`.',
  })
  @ApiOkResponse({ type: TenantPageDto })
  @ApiBadRequestResponse({ description: 'Filtros inválidos o campos desconocidos.' })
  list(@Query() query: ListTenantsQueryDto): Promise<PageResult<TenantSummary>> {
    return this.tenants.list(query);
  }

  /** Detalle de un colegio: admins, número de estudiantes y estado del schema. */
  @Get(':id')
  @ApiOperation({ summary: 'Ver el detalle de un colegio' })
  @ApiOkResponse({ type: TenantDetailDto })
  @ApiNotFoundResponse({ description: 'El colegio no existe.' })
  getDetail(@Param('id', ParseUUIDPipe) id: string): Promise<TenantDetail> {
    return this.tenants.getDetail(id);
  }

  /** Edita los datos del colegio; el DANE, el slug y el estado no cambian por aquí. */
  @Patch(':id')
  @ApiOperation({
    summary: 'Editar un colegio',
    description: 'Solo cambia los campos enviados; en los de contacto, `null` borra el dato.',
  })
  @ApiOkResponse({ type: TenantDetailDto })
  @ApiBadRequestResponse({
    description: 'Datos inválidos, barrio inexistente o campos no editables.',
  })
  @ApiNotFoundResponse({ description: 'El colegio no existe.' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateTenantDto,
  ): Promise<TenantDetail> {
    return this.tenants.update(id, input);
  }

  /** Desactiva el colegio y cierra las sesiones de sus usuarios. */
  @Post(':id/deactivate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Desactivar un colegio',
    description: 'Sus usuarios pierden la sesión y no pueden entrar. Los datos se conservan.',
  })
  @ApiOkResponse({ type: TenantSummaryDto })
  @ApiNotFoundResponse({ description: 'El colegio no existe.' })
  @ApiConflictResponse({ description: 'El colegio todavía no está listo (PROVISIONING o ERROR).' })
  deactivate(@Param('id', ParseUUIDPipe) id: string): Promise<TenantSummary> {
    return this.tenants.deactivate(id);
  }

  /** Vuelve a activar un colegio desactivado. */
  @Post(':id/activate')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reactivar un colegio' })
  @ApiOkResponse({ type: TenantSummaryDto })
  @ApiNotFoundResponse({ description: 'El colegio no existe.' })
  @ApiConflictResponse({ description: 'El colegio todavía no está listo (PROVISIONING o ERROR).' })
  activate(@Param('id', ParseUUIDPipe) id: string): Promise<TenantSummary> {
    return this.tenants.activate(id);
  }
}
