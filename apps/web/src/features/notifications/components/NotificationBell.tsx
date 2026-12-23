import { Bell, ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { useLocation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { BrandStripe } from '@/components/ui/brand-stripe';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogScreen,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { useMediaQuery } from '@/lib/use-media-query';
import { useUnreadCount } from '../api';
import { NotificationList } from './NotificationList';

/**
 * Campana de la cabecera (HU-50F), igual para los tres roles. El punto verde sale
 * si hay algo sin leer. Al abrirla muestra la lista: flotante en escritorio y a
 * pantalla completa en el celular.
 */
export function NotificationBell() {
  const { key: locationKey } = useLocation();
  const isWide = useMediaQuery('(min-width: 640px)');
  const { data } = useUnreadCount();
  const unread = data?.count ?? 0;

  // Guardamos en qué visita se abrió: así se cierra sola al seguir un enlace y
  // también con el botón "atrás" del celular.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === locationKey;
  const setOpen = (value: boolean) => setOpenedAt(value ? locationKey : null);

  const trigger = {
    'aria-label': unread > 0 ? `Notificaciones, ${unread} sin leer` : 'Notificaciones',
    render: (
      <Button
        variant="ghost"
        size="icon"
        // Mide 40 px, pero el `after` deja un área de toque de 44 px.
        className="relative size-10 text-white after:absolute after:-inset-0.5 hover:bg-white/10 hover:text-white focus-visible:border-baq-green-300 focus-visible:ring-baq-green-300 aria-expanded:bg-transparent aria-expanded:text-baq-green-300 lg:text-baq-blue-600 lg:hover:bg-accent lg:hover:text-baq-blue-600 lg:focus-visible:border-ring lg:focus-visible:ring-ring/50 lg:aria-expanded:text-baq-green-600"
      />
    ),
    children: (
      <>
        <Bell className="size-5.5" />
        {unread > 0 ? (
          <span
            aria-hidden="true"
            data-testid="unread-dot"
            className="absolute top-2 right-2 size-3.25 rounded-full border-2 border-baq-blue-600 bg-baq-green-400 lg:border-white lg:bg-baq-green-600"
          />
        ) : null}
      </>
    ),
  };

  if (!isWide) {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger {...trigger} />
        <DialogScreen>
          <header className="flex h-16 shrink-0 items-center gap-2 bg-baq-blue-600 px-4 text-white">
            <DialogClose
              aria-label="Volver"
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="-ml-2.5 size-11 text-white hover:bg-white/10 hover:text-white focus-visible:ring-baq-green-300"
                />
              }
            >
              <ChevronLeft className="size-5.5" />
            </DialogClose>
            <DialogTitle className="font-brand text-[17px] font-bold">Notificaciones</DialogTitle>
          </header>
          <BrandStripe variant="red" thickness={6} className="shrink-0" />
          <NotificationList fullScreen />
        </DialogScreen>
      </Dialog>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger {...trigger} />
      <PopoverContent
        align="end"
        sideOffset={8}
        // Siempre debajo de la campana: con una lista larga saltaba a un lado. Lo que no
        // quepa se desplaza por dentro.
        collisionAvoidance={{ side: 'none', fallbackAxisSide: 'none' }}
        className="max-h-[min(var(--available-height),36rem)] w-100"
      >
        <div className="flex shrink-0 items-center gap-2.5 px-4 py-3.5">
          <PopoverTitle className="font-brand text-lg font-semibold">Notificaciones</PopoverTitle>
          {unread > 0 ? <Badge variant="green">{unread} sin leer</Badge> : null}
        </div>
        <NotificationList />
      </PopoverContent>
    </Popover>
  );
}
