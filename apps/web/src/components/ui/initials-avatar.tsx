import { cn } from '@/lib/utils';

/** Propiedades del avatar con iniciales. */
export interface InitialsAvatarProps {
  /** Letras a mostrar (una o dos). */
  initials: string;
  /** Círculo para personas; cuadrado de esquinas redondeadas para colegios. */
  shape?: 'circle' | 'square';
  /** `md` (48 px) para tarjetas, `sm` (40 px) para filas de tabla y `lg` (80 px) para encabezados. */
  size?: 'sm' | 'md' | 'lg';
  /** `green` se usa para egresados. */
  tone?: 'blue' | 'green' | 'neutral';
  className?: string;
}

/** Tamaño de la caja por `size`; `SchoolMark` usa las mismas medidas para el logo. */
export const AVATAR_SIZES = { sm: 'size-10', md: 'size-12', lg: 'size-20' } as const;
const TEXT_SIZES = { sm: 'text-sm', md: 'text-base', lg: 'text-2xl' } as const;

const TONES = {
  blue: 'bg-baq-blue-100 text-baq-blue-600',
  green: 'bg-baq-green-50 text-baq-green-700',
  neutral: 'bg-bg-subtle text-baq-blue-600',
} as const;

/**
 * Avatar decorativo con las iniciales. Es `aria-hidden`: el nombre completo ya
 * está escrito al lado, así que el lector de pantalla no repite las letras.
 */
export function InitialsAvatar({
  initials,
  shape = 'circle',
  size = 'md',
  tone = 'blue',
  className,
}: InitialsAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-brand font-semibold',
        AVATAR_SIZES[size],
        TEXT_SIZES[size],
        shape === 'circle' ? 'rounded-full' : 'rounded-[10px]',
        TONES[tone],
        className,
      )}
    >
      {initials}
    </span>
  );
}
