import { useCallback, useSyncExternalStore } from 'react';

/**
 * Dice si la ventana cumple una media query y se actualiza cuando cambia. Es para
 * cuando cambia el componente; si solo cambian los estilos, usa `sm:` o `lg:`.
 *
 * @param query Por ejemplo `(min-width: 640px)`.
 * @returns `true` si se cumple, o si el navegador no sabe evaluarla.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia?.(query);
      media?.addEventListener('change', onChange);
      return () => media?.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? true);
}
