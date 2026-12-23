import type { NotificationItem, PageResult, UnreadCountResponse } from '@nexoedu/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { nextPage } from './notifications.rules';

// El contador cuelga de la misma llave: al invalidarla se refrescan los dos.
const NOTIFICATIONS_KEY = ['notifications'] as const;
const PAGE_SIZE = 10;
const UNREAD_REFETCH_MS = 60_000;

/**
 * Cuántas notificaciones sin leer tiene la persona (`GET /notifications/unread-count`).
 * Se consulta cada minuto. Si falla no se avisa: se vuelve a intentar al siguiente.
 */
export function useUnreadCount() {
  return useQuery({
    queryKey: [...NOTIFICATIONS_KEY, 'unread-count'],
    queryFn: () => apiFetch<UnreadCountResponse>('/notifications/unread-count'),
    refetchInterval: UNREAD_REFETCH_MS,
  });
}

/** Notificaciones de la persona, la más reciente primero, de a 10 (`GET /notifications`). */
export function useNotifications() {
  return useInfiniteQuery({
    queryKey: [...NOTIFICATIONS_KEY, 'list'],
    queryFn: ({ pageParam }) =>
      apiFetch<PageResult<NotificationItem>>(
        `/notifications?page=${pageParam}&pageSize=${PAGE_SIZE}`,
      ),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  });
}

/** Marca una notificación como leída y refresca la lista y el contador. */
export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
    onError: toastApiError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });
}
