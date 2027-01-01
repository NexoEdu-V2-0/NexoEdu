import { ApiPropertyOptional } from '@nestjs/swagger';
import { AuditAction, type ListAuditLogsQuery } from '@nexoedu/shared';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';

/** Filtros de `GET /audit-logs` (contratos §6.2, HU-16). */
export class ListAuditLogsQueryDto implements ListAuditLogsQuery {
  @ApiPropertyOptional({ default: 1, minimum: 1, description: 'Número de página, desde 1.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    default: 20,
    minimum: 1,
    maximum: 100,
    description: 'Cantidad de elementos por página.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;

  @ApiPropertyOptional({ format: 'uuid', description: 'Solo acciones de esta institución.' })
  @IsOptional()
  @IsUUID()
  tenantId?: string;

  @ApiPropertyOptional({
    enum: AuditAction,
    enumName: 'AuditAction',
    description: 'Solo registros de esta acción.',
  })
  @IsOptional()
  @IsIn(Object.values(AuditAction))
  action?: AuditAction;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'Desde este día (Bogotá), incluido.' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from debe tener el formato YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Hasta este día (Bogotá), incluido.' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to debe tener el formato YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  to?: string;
}
