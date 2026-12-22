import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, type MouseEvent } from 'react';
import { SidebarContent, type SidebarContentProps } from '@/components/layout/SidebarContent';
import { cn } from '@/lib/utils';

type AppSidebarProps = SidebarContentProps & {
  /** Si el sidebar está colapsado. */
  collapsed: boolean;
  /** Alterna el estado colapsado. */
  onToggleCollapse: () => void;
  /** Lo muestra en la vitrina a cualquier ancho, con el alto de su marco. */
  preview?: boolean;
};

/**
 * Sidebar de escritorio de NexoEdu. En el celular no se ve: allí se usa `MobileSidebar`.
 */
export function AppSidebar({
  collapsed,
  onToggleCollapse,
  preview = false,
  ...content
}: AppSidebarProps) {
  const asideRef = useRef<HTMLElement>(null);
  const restoreFocus = useRef(false);

  // Al contraer o expandir desaparece el botón que se pulsó; sin esto el foco
  // del teclado se iría al inicio de la página.
  useEffect(() => {
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    asideRef.current?.querySelector<HTMLElement>('[data-sidebar-toggle]')?.focus();
  }, [collapsed]);

  function toggle() {
    restoreFocus.current = asideRef.current?.contains(document.activeElement) ?? false;
    onToggleCollapse();
  }

  /** Colapsado, un clic en cualquier espacio vacío del sidebar lo expande. */
  function handleEmptySpaceClick(event: MouseEvent<HTMLElement>) {
    if (!collapsed) return;
    if ((event.target as Element).closest('a, button')) return;
    toggle();
  }

  return (
    <aside
      ref={asideRef}
      className={cn(
        'group/sidebar z-20 w-72 shrink-0 flex-col bg-baq-blue-600 text-white transition-all duration-200 select-none',
        '**:focus-visible:outline-2 **:focus-visible:-outline-offset-2 **:focus-visible:outline-baq-green-300 **:focus-visible:outline-solid',
        preview ? 'relative flex' : 'sticky top-0 hidden h-dvh lg:flex',
        collapsed && 'w-20 cursor-pointer',
      )}
      aria-label="Barra lateral de navegación"
      onClick={handleEmptySpaceClick}
    >
      {/*
        Botón sobre el borde, a la altura de los isotipos. Copia la silueta y los colores
        del de contraer; la sombra lo despega del sidebar.
      */}
      {collapsed && (
        <button
          type="button"
          onClick={toggle}
          className="group/expand absolute top-15 -right-4 z-10 flex h-8 w-8 rounded-lg bg-baq-blue-500 text-baq-blue-200 opacity-0 shadow-md transition-opacity group-hover/sidebar:opacity-100 hover:text-white focus-visible:opacity-100"
          title="Expandir barra lateral"
          aria-label="Expandir barra lateral"
        >
          <span className="flex h-full w-full items-center justify-center rounded-lg transition-colors group-hover/expand:bg-white/10">
            <ChevronRight className="h-4 w-4" />
          </span>
        </button>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <SidebarContent
          {...content}
          collapsed={collapsed}
          onExpand={toggle}
          cornerAction={
            !collapsed && (
              <button
                type="button"
                onClick={toggle}
                data-sidebar-toggle
                className="group/collapse absolute top-5 right-5 flex h-8 w-8 cursor-pointer rounded-lg text-baq-blue-200 transition-colors outline-none hover:bg-baq-blue-500 hover:text-white"
                title="Contraer menú"
                aria-label="Contraer menú"
              >
                <span className="flex h-full w-full items-center justify-center rounded-lg transition-colors group-hover/collapse:bg-white/10">
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>
            )
          }
        />
      </div>
    </aside>
  );
}
