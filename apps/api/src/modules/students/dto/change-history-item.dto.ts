import { ApiProperty } from '@nestjs/swagger';
import {
  ChangeSource,
  type ChangeHistoryAuthor,
  type ChangeHistoryItem,
  type PageResult,
} from '@nexoedu/shared';

/** Autor de un cambio del historial en Swagger. */
export class ChangeHistoryAuthorDto implements ChangeHistoryAuthor {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, nullable: true, description: 'null para admin y superadmin.' })
  displayName!: string | null;

  @ApiProperty({ format: 'email' })
  email!: string;
}

/** Fila del historial de cambios en Swagger. */
export class ChangeHistoryItemDto implements ChangeHistoryItem {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'gradeCode' })
  field!: string;

  @ApiProperty({ type: String, nullable: true })
  oldValue!: string | null;

  @ApiProperty({ type: String, nullable: true })
  newValue!: string | null;

  @ApiProperty({ enum: ChangeSource, enumName: 'ChangeSource' })
  source!: ChangeHistoryItem['source'];

  @ApiProperty({ format: 'date-time' })
  changedAt!: string;

  @ApiProperty({
    type: ChangeHistoryAuthorDto,
    nullable: true,
    description: 'null si el cambio lo hizo el sistema.',
  })
  changedBy!: ChangeHistoryAuthorDto | null;
}

/** Página del historial publicada en Swagger. */
export class ChangeHistoryPageDto implements PageResult<ChangeHistoryItem> {
  @ApiProperty({ type: [ChangeHistoryItemDto] })
  items!: ChangeHistoryItemDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}
