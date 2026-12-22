import { X } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Callout, type CalloutProps } from './callout';

/** Propiedades de {@link DismissibleCallout}. */
export interface DismissibleCalloutProps extends CalloutProps {
  /** Nombre único del aviso, para recordar que ya se ocultó. */
  id: string;
}

const storageKey = (id: string) => `nexoedu.hidden-notice.${id}`;

// El navegador puede bloquear localStorage (modo privado estricto). Si pasa, el
// aviso igual se puede cerrar, pero vuelve a salir la próxima vez.
function wasHidden(id: string): boolean {
  try {
    return localStorage.getItem(storageKey(id)) !== null;
  } catch {
    return false;
  }
}

function rememberHidden(id: string): void {
  try {
    localStorage.setItem(storageKey(id), '1');
  } catch {
    // Sin almacenamiento no hay nada que recordar.
  }
}

/**
 * Aviso informativo que se puede ocultar y no vuelve a salir en ese navegador.
 * Es para explicaciones que se leen una vez, no para errores ni advertencias.
 */
export function DismissibleCallout({ id, className, ...props }: DismissibleCalloutProps) {
  const [hidden, setHidden] = useState(() => wasHidden(id));
  if (hidden) return null;
  return (
    <div className="relative">
      <Callout className={cn('pr-14', className)} {...props} />
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label="Ocultar aviso"
        className="absolute top-1 right-1"
        onClick={() => {
          rememberHidden(id);
          setHidden(true);
        }}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
