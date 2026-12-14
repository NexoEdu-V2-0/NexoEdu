import { XIcon } from 'lucide-react';
import type { RefObject } from 'react';
import { SidebarContent, type SidebarContentProps } from '@/components/layout/SidebarContent';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from '@/components/ui/drawer';

type MobileSidebarProps = SidebarContentProps & {
  /** Si el menú está abierto. */
  open: boolean;
  /** Se llama cuando el menú pide abrirse o cerrarse. */
  onOpenChange: (open: boolean) => void;
  /** Solo para la vitrina: marco dentro del que se dibuja, sin bloquear la página. */
  container?: RefObject<HTMLElement | null>;
};

/**
 * Menú del celular: panel que entra por la izquierda. Se cierra al deslizarlo,
 * tocar fuera, con Escape, con la X o al elegir una entrada.
 */
export function MobileSidebar({ open, onOpenChange, container, ...content }: MobileSidebarProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} modal={!container}>
      <DrawerContent
        container={container}
        className="overflow-y-auto [&_:focus-visible]:outline-2 [&_:focus-visible]:-outline-offset-2 [&_:focus-visible]:outline-baq-yellow-400 [&_:focus-visible]:outline-solid"
      >
        <DrawerTitle className="sr-only">Menú</DrawerTitle>
        <SidebarContent
          {...content}
          onNavigate={() => onOpenChange(false)}
          cornerAction={
            <DrawerClose
              render={
                <Button
                  variant="ghost"
                  size="icon-lg"
                  className="absolute top-5 right-4 text-baq-blue-200 after:absolute after:-inset-1 hover:bg-white/10 hover:text-white"
                />
              }
              aria-label="Cerrar menú"
            >
              <XIcon className="size-5" />
            </DrawerClose>
          }
        />
      </DrawerContent>
    </Drawer>
  );
}
