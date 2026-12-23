import { Eye, EyeOff } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { Input } from './input';

/**
 * Campo de contraseña con botón para mostrarla u ocultarla. Lo usan las
 * pantallas de cuenta (con `tone="glass"`) y la sección de cambiar contraseña.
 *
 * Acepta las mismas propiedades que `Input`, así que se conecta igual con
 * `register` de react-hook-form.
 */
export function PasswordInput({
  className,
  tone,
  ...props
}: Omit<ComponentProps<typeof Input>, 'type'>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        type={visible ? 'text' : 'password'}
        tone={tone}
        className={cn('pr-14', className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
        className={cn(
          'absolute top-1/2 right-1.5 z-1 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-xl text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
          tone === 'glass' &&
            'text-white/80 hover:bg-white/15 hover:text-white focus-visible:ring-white/55',
        )}
      >
        {visible ? (
          <EyeOff className="size-[18px]" aria-hidden="true" />
        ) : (
          <Eye className="size-[18px]" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
