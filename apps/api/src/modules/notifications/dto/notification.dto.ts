import { ApiProperty } from '@nestjs/swagger';
import {
  NotificationType,
  type NotificationItem,
  type PageResult,
  type UnreadCountResponse,
} from '@nexoedu/shared';

/** `NotificationItem` publicado en Swagger. */
export class NotificationItemDto implements NotificationItem {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: NotificationType, enumName: 'NotificationType' })
  type!: NotificationType;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty({ type: String, nullable: true, example: '/me/campaigns' })
  link!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  readAt!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

/** Página de notificaciones publicada en Swagger. */
export class NotificationPageDto implements PageResult<NotificationItem> {
  @ApiProperty({ type: [NotificationItemDto] })
  items!: NotificationItemDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}

/** `UnreadCountResponse` publicado en Swagger. */
export class UnreadCountDto implements UnreadCountResponse {
  @ApiProperty({ minimum: 0 })
  count!: number;
}
