import { NotificationType, type NotificationItem } from '@nexoedu/shared';
import { ArrowRightLeft, Bell, Clock, FileCheck2, Megaphone, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { notificationDate } from '../notifications.rules';

type Look = { icon: LucideIcon; className: string };

const LOOKS: Record<NotificationType, Look> = {
  [NotificationType.CAMPAIGN_NEW]: {
    icon: Megaphone,
    className: 'bg-baq-green-100 text-baq-green-700',
  },
  [NotificationType.CAMPAIGN_REMINDER]: {
    icon: Clock,
    className: 'bg-baq-yellow-100 text-baq-yellow-800',
  },
  [NotificationType.IMPORT_FINISHED]: {
    icon: FileCheck2,
    className: 'bg-baq-blue-100 text-baq-blue-600',
  },
  [NotificationType.EXIT_REQUEST]: {
    icon: ArrowRightLeft,
    className: 'bg-baq-yellow-100 text-baq-yellow-800',
  },
};
// Si la API estrena un tipo que esta versión de la web no conoce, igual se muestra.
const UNKNOWN_LOOK: Look = { icon: Bell, className: 'bg-baq-blue-50 text-baq-blue-600' };

type NotificationRowProps = {
  item: NotificationItem;
  /** Momento con el que se calcula "Hace N min". */
  now: number;
  /** Fecha corta, para el celular. */
  shortDate: boolean;
  /** Se llama al tocarla, solo si estaba sin leer. */
  onRead: (id: string) => void;
};

/** Una notificación. Con enlace lleva a su pantalla; sin enlace solo se marca como leída. */
export function NotificationRow({ item, now, shortDate, onRead }: NotificationRowProps) {
  const unread = item.readAt === null;
  const { icon: Icon, className: iconClassName } =
    (LOOKS as Partial<Record<string, Look>>)[item.type] ?? UNKNOWN_LOOK;

  const rowProps = {
    className: cn(
      'flex w-full items-start gap-3 px-4 py-3.5 text-left text-[15px] outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
      unread ? 'bg-baq-green-50/60 hover:bg-baq-green-50' : 'bg-card hover:bg-accent',
    ),
    onClick: () => {
      if (unread) onRead(item.id);
    },
  };

  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', iconClassName)}
      >
        <Icon className="size-4.5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            'leading-snug wrap-anywhere',
            unread ? 'font-bold text-text-primary' : 'font-semibold text-text-secondary',
          )}
        >
          {item.title}
        </span>
        <span className="line-clamp-2 text-sm leading-normal wrap-anywhere text-text-secondary">
          {item.body}
        </span>
        <time dateTime={item.createdAt} className="text-[13px] text-text-muted">
          {notificationDate(item.createdAt, now, shortDate)}
        </time>
      </span>
      <span className="mt-1.5 size-2.5 shrink-0">
        {unread ? (
          <span className="block size-full rounded-full bg-baq-green-600">
            <span className="sr-only">Sin leer</span>
          </span>
        ) : null}
      </span>
    </>
  );

  return (
    <li className="border-t border-border-subtle/70">
      {item.link ? (
        <Link to={item.link} {...rowProps}>
          {content}
        </Link>
      ) : (
        <button type="button" {...rowProps}>
          {content}
        </button>
      )}
    </li>
  );
}
