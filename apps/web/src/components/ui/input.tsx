// Componente de shadcn/ui (estilo base-nova). Se puede actualizar con el CLI de shadcn;
// si lo haces, conserva los cambios marcados con comentarios (variantes institucionales, alturas).
import * as React from 'react';
import { Input as InputPrimitive } from '@base-ui/react/input';
import { cn } from '@/lib/utils';

// Añadido: tamaño `lg` (54 px y radio de 16 px) para las pantallas públicas de
// cuenta (activación, restablecer contraseña), como en el diseño.
const INPUT_SIZES = {
  default: '',
  lg: 'h-[54px] rounded-2xl px-[18px] text-base',
} as const;

function Input({
  className,
  type,
  inputSize = 'default',
  ...props
}: React.ComponentProps<'input'> & { inputSize?: keyof typeof INPUT_SIZES }) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        'h-10 w-full min-w-0 rounded-[10px] border border-input bg-white px-3 py-1 text-[15px] transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
        // Añadido: solo lectura con fondo gris y texto secundario (campo de correo de la activación).
        'read-only:border-border read-only:bg-baq-blue-50 read-only:text-text-secondary',
        INPUT_SIZES[inputSize],
        className,
      )}
      {...props}
    />
  );
}

export { Input };
