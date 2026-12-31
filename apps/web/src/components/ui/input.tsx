// Componente de shadcn/ui (estilo base-nova). Se puede actualizar con el CLI de shadcn;
// si lo haces, conserva los cambios marcados con comentarios (variantes institucionales, alturas).
import * as React from 'react';
import { Input as InputPrimitive } from '@base-ui/react/input';
import { cn } from '@/lib/utils';

// Añadido: tamaño `lg`, de 54 px y radio de 16 px.
const INPUT_SIZES = {
  default: '',
  lg: 'h-[54px] rounded-2xl px-[18px] text-base',
} as const;

// Añadido: tono de vidrio para los campos que van sobre las fotos de las pantallas
// de cuenta. El de `autofill` evita el fondo blanco que pone el navegador cuando
// llena la clave guardada.
const INPUT_TONES = {
  default: '',
  glass:
    'h-14 rounded-[18px] border-0 bg-white/17 pr-[18px] pl-[50px] text-base text-white backdrop-blur-[14px] short:h-12 shorter:h-11 wide:h-16 wide:text-lg placeholder:text-white/70 read-only:bg-white/10 read-only:text-white focus-visible:bg-white/25 focus-visible:ring-white/55 aria-invalid:bg-status-danger/25 aria-invalid:ring-2 aria-invalid:ring-danger-200/90 autofill:[-webkit-text-fill-color:#fff] autofill:[transition:background-color_99999s]',
} as const;

function Input({
  className,
  type,
  inputSize = 'default',
  tone = 'default',
  ...props
}: React.ComponentProps<'input'> & {
  inputSize?: keyof typeof INPUT_SIZES;
  tone?: keyof typeof INPUT_TONES;
}) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        'h-10 w-full min-w-0 rounded-[10px] border border-input bg-white px-3 py-1 text-[15px] transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
        // Añadido: solo lectura con fondo gris y texto secundario (campo de correo de la activación).
        'read-only:border-border read-only:bg-baq-blue-50 read-only:text-text-secondary',
        // Añadido: Edge pone su propio ojo en las contraseñas y salían dos.
        '[&::-ms-clear]:hidden [&::-ms-reveal]:hidden',
        INPUT_SIZES[inputSize],
        INPUT_TONES[tone],
        className,
      )}
      {...props}
    />
  );
}

export { Input };
