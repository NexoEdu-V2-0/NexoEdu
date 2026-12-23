import type { NotificationItem } from '@nexoedu/shared';
import { CircleAlert } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toastApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils';
import { useMarkNotificationRead, useNotifications } from '../api';
import { flattenPages } from '../notifications.rules';
import { BellIllustration } from './BellIllustration';
import { NotificationRow } from './NotificationRow';

type NotificationListProps = {
  /** En el celular ocupa la pantalla: secciones, fechas cortas y vacío centrado. */
  fullScreen?: boolean;
};

/** Contenido de la campana: la lista con su carga, su error, su vacío y "Cargar más". */
export function NotificationList({ fullScreen = false }: NotificationListProps) {
  const query = useNotifications();
  const { mutate: markRead } = useMarkNotificationRead();
  const { data, error } = query;
  const failed = !data && error !== null;

  useEffect(() => {
    if (failed) toastApiError(error);
  }, [failed, error]);

  if (failed) {
    return (
      <Centered fullScreen={fullScreen}>
        <CircleAlert aria-hidden="true" className="size-7 text-danger-700" />
        <p className="text-text-secondary">No pudimos cargar tus notificaciones.</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          Reintentar
        </Button>
      </Centered>
    );
  }
  if (!data) return <LoadingRows />;

  const items = flattenPages(data.pages);
  if (items.length === 0) {
    return (
      <Centered fullScreen={fullScreen}>
        <BellIllustration className={fullScreen ? 'w-50' : 'w-37.5'} />
        <h3
          className={cn('mt-1.5 font-brand font-semibold', fullScreen ? 'text-[22px]' : 'text-lg')}
        >
          {fullScreen ? 'Aún no tienes notificaciones' : 'No tienes notificaciones'}
        </h3>
        <p className="max-w-70 text-text-secondary">
          Aquí te avisaremos cuando haya campañas nuevas o te falte actualizar tus datos.
        </p>
      </Centered>
    );
  }

  const rows = (list: NotificationItem[]) =>
    list.map((item) => (
      <NotificationRow
        key={item.id}
        item={item}
        // La hora de la última respuesta: al reabrir la lista se vuelve a pedir.
        now={query.dataUpdatedAt}
        shortDate={fullScreen}
        onRead={markRead}
      />
    ));

  async function loadMore() {
    const result = await query.fetchNextPage();
    if (result.isFetchNextPageError) toastApiError(result.error);
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {fullScreen ? (
        <>
          <Section title="Nuevas" rows={rows(items.filter(({ readAt }) => readAt === null))} />
          <Section title="Anteriores" rows={rows(items.filter(({ readAt }) => readAt !== null))} />
        </>
      ) : (
        <ul>{rows(items)}</ul>
      )}
      {query.hasNextPage ? (
        <div className="flex justify-center border-t border-border-subtle/70 px-4 py-2.5">
          <Button
            variant="ghost"
            disabled={query.isFetchingNextPage}
            onClick={() => void loadMore()}
          >
            {query.isFetchingNextPage ? 'Cargando…' : 'Cargar más'}
          </Button>
        </div>
      ) : data.pages.length > 1 ? (
        <p className="border-t border-border-subtle/70 px-4 py-3.5 text-center text-sm text-text-muted">
          No hay más notificaciones
        </p>
      ) : null}
    </div>
  );
}

/** Sección del celular; sin filas no se muestra. */
function Section({ title, rows }: { title: string; rows: React.ReactElement[] }) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h3 className="px-4 pt-4 pb-2 font-brand text-sm font-semibold text-text-secondary">
        {title}
      </h3>
      <ul className="border-b border-border-subtle/70 bg-card">{rows}</ul>
    </section>
  );
}

function Centered({ fullScreen, children }: { fullScreen: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        'flex flex-1 flex-col items-center justify-center gap-3 overflow-y-auto px-6 text-center text-[15px]',
        fullScreen ? 'pb-14' : 'border-t border-border-subtle/70 py-8',
      )}
    >
      {children}
    </div>
  );
}

function LoadingRows() {
  return (
    <ul aria-busy="true" aria-label="Cargando notificaciones">
      {[0, 1, 2].map((row) => (
        <li key={row} className="flex gap-3 border-t border-border-subtle/70 px-4 py-3.5">
          <Skeleton className="size-9 shrink-0" />
          <span className="flex flex-1 flex-col gap-2 pt-0.5">
            <Skeleton className="h-3 w-[70%]" />
            <Skeleton className="h-2.5 w-[95%]" />
            <Skeleton className="h-2.5 w-[40%]" />
          </span>
        </li>
      ))}
    </ul>
  );
}
