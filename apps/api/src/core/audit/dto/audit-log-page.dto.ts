import { ApiProperty } from '@nestjs/swagger';
import { AccessMode, AuditAction, type AuditLogItem, type PageResult } from '@nexoedu/shared';

/** Una fila de auditoría en la documentación de Swagger. */
export class AuditLogItemDto implements AuditLogItem {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ description: 'ISO 8601 en UTC.' }) createdAt!: string;
  @ApiProperty({ enum: AuditAction, enumName: 'AuditAction' }) action!: AuditAction;
  @ApiProperty({ type: String, nullable: true }) actorUserId!: string | null;
  @ApiProperty({ type: String, nullable: true }) actorEmail!: string | null;
  @ApiProperty({ type: String, nullable: true }) actorRole!: string | null;
  @ApiProperty({ type: String, nullable: true }) tenantId!: string | null;
  @ApiProperty({ type: String, nullable: true }) tenantName!: string | null;
  @ApiProperty({ type: String, nullable: true }) entityType!: string | null;
  @ApiProperty({ type: String, nullable: true }) entityId!: string | null;
  @ApiProperty({ enum: AccessMode, enumName: 'AccessMode' }) accessMode!: AccessMode;
  @ApiProperty({ type: String, nullable: true }) ip!: string | null;
  @ApiProperty({ type: String, nullable: true }) correlationId!: string | null;
  @ApiProperty({ type: 'object', additionalProperties: true, nullable: true })
  metadata!: Record<string, unknown> | null;
}

/** Página de auditoría en la documentación de Swagger. */
export class AuditLogPageDto implements PageResult<AuditLogItem> {
  @ApiProperty({ type: [AuditLogItemDto] }) items!: AuditLogItemDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}
