import { Check, CircleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';

/** Propiedades de {@link AuthField}. */
export interface AuthFieldProps {
  label: string;
  /** Id del campo: une la etiqueta y nombra el mensaje de abajo (`<id>-message`). */
  id: string;
  /** Ícono de la izquierda. */
  icon: LucideIcon;
  /** Ícono de la derecha (por ejemplo, el candado del correo que no se puede cambiar). */
  trailingIcon?: LucideIcon;
  /** Error de validación. Reemplaza a la ayuda y a la confirmación. */
  error?: string;
  /** Confirmación en verde, por ejemplo "Las contraseñas coinciden." */
  success?: string;
  hint?: string;
  /** El `Input` o `PasswordInput` con `tone="glass"`. */
  children: ReactNode;
}

/**
 * Campo de las pantallas de cuenta: hace lo mismo que `FormField`, pero con los
 * colores para ir sobre las fotos y con un ícono dentro del campo.
 */
export function AuthField({
  label,
  id,
  icon: Icon,
  trailingIcon: TrailingIcon,
  error,
  success,
  hint,
  children,
}: AuthFieldProps) {
  return (
    <div className="flex flex-col gap-2 short:gap-1.5">
      <Label htmlFor={id} className="font-semibold text-white/95 wide:text-base">
        {label}
      </Label>
      <div className="relative">
        {children}
        <Icon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-[17px] z-1 size-5 -translate-y-1/2 text-white/80 wide:size-[22px]"
        />
        {TrailingIcon ? (
          <TrailingIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-4 z-1 size-[18px] -translate-y-1/2 text-white/80"
          />
        ) : null}
      </div>
      {error ? (
        <p
          id={`${id}-message`}
          role="alert"
          className="flex gap-1.5 text-sm text-danger-200 wide:text-base"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : success ? (
        <p id={`${id}-message`} className="flex gap-1.5 text-sm text-baq-green-300 wide:text-base">
          <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {success}
        </p>
      ) : hint ? (
        <p id={`${id}-message`} className="text-sm text-white/80 wide:text-base">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
