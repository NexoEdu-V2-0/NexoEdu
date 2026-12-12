import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type TenantSummary } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { TenantSummaryDto } from './dto/tenant-summary.dto';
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
}
