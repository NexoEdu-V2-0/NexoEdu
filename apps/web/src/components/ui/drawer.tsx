// Panel lateral sobre el Drawer de Base UI (trae gesto de deslizar, Escape y foco atrapado).
import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer';
import { cn } from '@/lib/utils';

function Drawer(props: DrawerPrimitive.Root.Props) {
  return <DrawerPrimitive.Root data-slot="drawer" swipeDirection="left" {...props} />;
}

function DrawerClose(props: DrawerPrimitive.Close.Props) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

function DrawerTitle(props: DrawerPrimitive.Title.Props) {
  return <DrawerPrimitive.Title data-slot="drawer-title" {...props} />;
}

function DrawerContent({
  className,
  children,
  container,
  ...props
}: DrawerPrimitive.Popup.Props & {
  /** Si se pasa, el panel se dibuja dentro de ese elemento y no sobre toda la ventana. */
  container?: DrawerPrimitive.Portal.Props['container'];
}) {
  const position = container ? 'absolute' : 'fixed';

  return (
    <DrawerPrimitive.Portal container={container}>
      <DrawerPrimitive.Backdrop
        data-slot="drawer-overlay"
        className={cn(
          position,
          'inset-0 z-50 bg-baq-blue-900/60 backdrop-blur-[2px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0',
        )}
      />
      <DrawerPrimitive.Viewport className={cn(position, 'inset-0 z-50 flex')}>
        <DrawerPrimitive.Popup
          data-slot="drawer-content"
          className={cn(
            'flex h-full w-72 max-w-[85%] [transform:translateX(var(--drawer-swipe-movement-x))] flex-col bg-baq-blue-600 text-white transition-transform duration-200 outline-none data-ending-style:[transform:translateX(-100%)] data-starting-style:[transform:translateX(-100%)] data-swiping:duration-0 data-swiping:select-none',
            className,
          )}
          {...props}
        >
          {children}
        </DrawerPrimitive.Popup>
      </DrawerPrimitive.Viewport>
    </DrawerPrimitive.Portal>
  );
}

export { Drawer, DrawerClose, DrawerContent, DrawerTitle };
