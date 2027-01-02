import type { PageQuery } from './pagination';

/**
 * Tipos de notificación in-app. Espeja el enum `NotificationType` de Prisma.
 *
 * - `CAMPAIGN_NEW`: novedad de una campaña: se publicó una para la que el estudiante es elegible o
 *   cambió de etapa una en la que está inscrito (HU-113).
 * - `CAMPAIGN_REMINDER`: recordatorio de una campaña que el estudiante aún no completa.
 * - `IMPORT_FINISHED`: terminó una carga masiva del colegio (para su administrador).
 * - `EXIT_REQUEST`: llegó una solicitud de traslado o retiro (para los administradores) o el
 *   colegio la rechazó (para el estudiante).
 */
export const NotificationType = {
  CAMPAIGN_NEW: 'CAMPAIGN_NEW',
  CAMPAIGN_REMINDER: 'CAMPAIGN_REMINDER',
  IMPORT_FINISHED: 'IMPORT_FINISHED',
  EXIT_REQUEST: 'EXIT_REQUEST',
} as const;

/** Tipo de los valores posibles de {@link NotificationType}. */
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

/** Largo máximo del título de una notificación. */
export const NOTIFICATION_TITLE_MAX_LENGTH = 120;

/** Largo máximo del cuerpo de una notificación. */
export const NOTIFICATION_BODY_MAX_LENGTH = 500;

/** Largo máximo del enlace de una notificación. */
export const NOTIFICATION_LINK_MAX_LENGTH = 300;

/**
 * Una notificación in-app, como la devuelve `GET /notifications`.
 */
export interface NotificationItem {
  id: string;
  type: NotificationType;
  /** Título corto (hasta {@link NOTIFICATION_TITLE_MAX_LENGTH} caracteres). */
  title: string;
  /** Mensaje (hasta {@link NOTIFICATION_BODY_MAX_LENGTH} caracteres). */
  body: string;
  /**
   * Ruta interna de la web a la que lleva la notificación (empieza por `/`,
   * nunca por `//` ni con esquema), o `null` si no lleva a ningún lado.
   */
  link: string | null;
  /** Fecha en que se leyó, en ISO 8601 (UTC), o `null` si sigue sin leer. */
  readAt: string | null;
  /** Fecha de creación en ISO 8601 (UTC). */
  createdAt: string;
}

/** Respuesta de `GET /notifications/unread-count`. */
export interface UnreadCountResponse {
  /** Cantidad de notificaciones sin leer del usuario autenticado. */
  count: number;
}

/**
 * Parámetros de `GET /notifications`: solo paginación, porque la lista no se
 * busca ni se reordena (siempre va la más reciente primero).
 */
export type NotificationListQuery = Pick<PageQuery, 'page' | 'pageSize'>;
