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
    <Drawer open={open} onOpenChange={onOpenChange} modal={!container} swipeDirection="left">
      {/* Los `data-[swipe-direction=left]` quitan el borde y el redondeo que trae shadcn. */}
      <DrawerContent
        container={container}
        // Velo azul tinta al 55 %, como el diseño.
        overlayClassName="bg-baq-blue-600/55"
        // 324 px (máximo 90 % del ancho), como el diseño del menú del celular.
        className="max-w-[90%] bg-baq-blue-600 text-white [--drawer-bleed-background:var(--color-baq-blue-600)] data-[swipe-axis=x]:[--drawer-content-width:20.25rem] data-[swipe-axis=x]:sm:[--drawer-content-width:20.25rem] data-[swipe-direction=left]:rounded-r-none data-[swipe-direction=left]:border-r-0 **:focus-visible:outline-2 **:focus-visible:-outline-offset-2 **:focus-visible:outline-baq-green-300 **:focus-visible:outline-solid"
      >
        <DrawerTitle className="sr-only">Menú</DrawerTitle>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <SidebarContent
            {...content}
            variant="mobile"
            onNavigate={() => onOpenChange(false)}
            cornerAction={
              <DrawerClose
                render={
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    className="absolute top-2 right-2 size-11 text-baq-blue-200 after:absolute after:-inset-1 hover:bg-white/10 hover:text-white"
                  />
                }
                aria-label="Cerrar menú"
              >
                <XIcon className="size-5" />
              </DrawerClose>
            }
          />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
