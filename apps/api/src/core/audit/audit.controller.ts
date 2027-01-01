import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type AuditLogItem, type PageResult } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuditService } from './audit.service';
import { AuditLogPageDto } from './dto/audit-log-page.dto';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.dto';

/** Consulta de la auditoría. Solo para el superadmin; no depende de un colegio. */
@ApiTags('Auditoría')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Solo el superadmin puede consultar la auditoría.' })
@Roles(Role.SUPER_ADMIN)
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  /** Página de auditoría con filtros. Consultarla no genera otro registro. */
  @Get()
  @ApiOperation({
    summary: 'Listar la auditoría',
    description:
      'De la más reciente a la más antigua. `from` y `to` son fechas de Bogotá (YYYY-MM-DD), ambas incluidas.',
  })
  @ApiOkResponse({ type: AuditLogPageDto })
  @ApiBadRequestResponse({ description: 'Filtros inválidos o `from` posterior a `to`.' })
  list(@Query() query: ListAuditLogsQueryDto): Promise<PageResult<AuditLogItem>> {
    return this.audit.list(query);
  }
}
