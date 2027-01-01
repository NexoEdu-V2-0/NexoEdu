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
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type PageResult, type TenantDetail, type TenantSummary } from '@nexoedu/shared';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { ListTenantsQueryDto } from './dto/list-tenants-query.dto';
import { TenantDetailDto, TenantPageDto } from './dto/tenant-detail.dto';
import { TenantSummaryDto } from './dto/tenant-summary.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { TenantsService } from './tenants.service';

/** Gestión de colegios. Todo es solo para el superadmin. */
@ApiTags('Instituciones')
@ApiBearerAuth()
@ApiErrorResponses({ 403: 'Solo el superadmin puede gestionar instituciones.' })
@Roles(Role.SUPER_ADMIN)
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  /** Registra el colegio y empieza a prepararlo. Responde antes de que termine. */
  @Post()
  @HttpCode(202)
  @ApiOperation({
    summary: 'Registrar una institución',
    description:
      '**Rol:** Superadmin\n\nCrea la institución en estado PROVISIONING y a su administrador. La preparación (schema, tablas e invitación) sigue en segundo plano. El correo del administrador no puede tener ya una cuenta.',
  })
  @ApiAcceptedResponse({ type: TenantSummaryDto })
  @ApiErrorResponses({
    400: 'Datos inválidos o barrio inexistente.',
    409: 'El código DANE o el correo ya están registrados.',
  })
  create(@Body() input: CreateTenantDto): Promise<TenantSummary> {
    return this.tenants.create(input);
  }

  /** Vuelve a intentar la preparación de un colegio que quedó en ERROR. */
  @Post(':id/retry-provisioning')
  @HttpCode(202)
  @ApiOperation({
    summary: 'Reintentar la preparación de una institución',
    description:
      '**Rol:** Superadmin\n\nAcepta instituciones en ERROR, o en PROVISIONING si la preparación quedó a medias.',
  })
  @ApiAcceptedResponse({ type: TenantSummaryDto })
  @ApiParam({ name: 'id', description: 'Id de la institución.', format: 'uuid' })
  @ApiErrorResponses({
    404: 'La institución no existe.',
    409: 'La institución ya está lista o se está preparando.',
  })
  retryProvisioning(@Param('id', ParseUUIDPipe) id: string): Promise<TenantSummary> {
    return this.tenants.retryProvisioning(id);
  }

  /** Lista de colegios con búsqueda, filtros y paginación en el servidor. */
  @Get()
  @ApiOperation({
    summary: 'Listar instituciones',
    description:
      '**Rol:** Superadmin\n\nPágina de instituciones. `search` busca en el nombre o el inicio del DANE; `sort` acepta `campo` o `-campo`.',
  })
  @ApiOkResponse({ type: TenantPageDto })
  @ApiErrorResponses({ 400: 'Filtros inválidos o campos desconocidos.' })
  list(@Query() query: ListTenantsQueryDto): Promise<PageResult<TenantSummary>> {
    return this.tenants.list(query);
  }

  /** Detalle de un colegio: admins, número de estudiantes y estado del schema. */
  @Get(':id')
  @ApiOperation({
    summary: 'Ver el detalle de una institución',
    description:
      '**Rol:** Superadmin\n\nIncluye administradores, número de estudiantes (0 si no está ACTIVE) y estado de la preparación.',
  })
  @ApiOkResponse({ type: TenantDetailDto })
  @ApiParam({ name: 'id', description: 'Id de la institución.', format: 'uuid' })
  @ApiErrorResponses({ 404: 'La institución no existe.' })
  getDetail(@Param('id', ParseUUIDPipe) id: string): Promise<TenantDetail> {
    return this.tenants.getDetail(id);
  }

  /** Edita los datos del colegio; el DANE, el slug y el estado no cambian por aquí. */
  @Patch(':id')
  @ApiOperation({
    summary: 'Editar una institución',
    description:
      '**Rol:** Superadmin\n\nSolo cambia los campos enviados; en los de contacto, `null` borra el dato. El DANE y el estado no se editan aquí. Los cambios quedan auditados.',
  })
  @ApiOkResponse({ type: TenantDetailDto })
  @ApiParam({ name: 'id', description: 'Id de la institución.', format: 'uuid' })
  @ApiErrorResponses({
    400: 'Datos inválidos, barrio inexistente o campos no editables.',
    404: 'La institución no existe.',
  })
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
    summary: 'Desactivar una institución',
    description:
      '**Rol:** Superadmin\n\nSus usuarios pierden la sesión y no pueden entrar. Los datos se conservan. Queda auditado.',
  })
  @ApiOkResponse({ type: TenantSummaryDto })
  @ApiParam({ name: 'id', description: 'Id de la institución.', format: 'uuid' })
  @ApiErrorResponses({
    404: 'La institución no existe.',
    409: 'La institución todavía no está lista (PROVISIONING o ERROR).',
  })
  deactivate(@Param('id', ParseUUIDPipe) id: string): Promise<TenantSummary> {
    return this.tenants.deactivate(id);
  }

  /** Vuelve a activar un colegio desactivado. */
  @Post(':id/activate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Reactivar una institución',
    description:
      '**Rol:** Superadmin\n\nSi ya estaba activa no cambia nada. El cambio queda auditado.',
  })
  @ApiOkResponse({ type: TenantSummaryDto })
  @ApiParam({ name: 'id', description: 'Id de la institución.', format: 'uuid' })
  @ApiErrorResponses({
    404: 'La institución no existe.',
    409: 'La institución todavía no está lista (PROVISIONING o ERROR).',
  })
  activate(@Param('id', ParseUUIDPipe) id: string): Promise<TenantSummary> {
    return this.tenants.activate(id);
  }
}
