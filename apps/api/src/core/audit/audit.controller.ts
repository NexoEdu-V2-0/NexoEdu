import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role, type AuditLogItem, type PageResult } from '@nexoedu/shared';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuditService } from './audit.service';
import { AuditLogPageDto } from './dto/audit-log-page.dto';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.dto';

/** Consulta de la auditoría. Solo para el superadmin; no depende de un colegio. */
@ApiTags('Auditoría')
@ApiBearerAuth()
@ApiErrorResponses({ 403: 'Solo el superadmin puede consultar la auditoría.' })
@Roles(Role.SUPER_ADMIN)
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  /** Página de auditoría con filtros. Consultarla no genera otro registro. */
  @Get()
  @ApiOperation({
    summary: 'Listar la auditoría',
    description:
      '**Rol:** Superadmin\n\nDe la más reciente a la más antigua. `from` y `to` son fechas de Bogotá (YYYY-MM-DD), ambas incluidas. Consultarla no genera otro registro.',
  })
  @ApiOkResponse({ type: AuditLogPageDto })
  @ApiErrorResponses({ 400: 'Filtros inválidos o `from` posterior a `to`.' })
  list(@Query() query: ListAuditLogsQueryDto): Promise<PageResult<AuditLogItem>> {
    return this.audit.list(query);
  }
}
