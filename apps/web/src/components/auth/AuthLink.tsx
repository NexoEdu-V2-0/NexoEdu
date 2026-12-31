import { Link, type LinkProps } from 'react-router';
import { cn } from '@/lib/utils';

/** Clases de los textos que se tocan en las pantallas de cuenta (enlace o botón). */
export const authLinkClass =
  'rounded-md px-0.5 py-1.5 text-[15px] font-semibold text-white underline underline-offset-3 outline-none hover:opacity-90 focus-visible:ring-3 focus-visible:ring-white/55 disabled:opacity-60 wide:text-[17px]';

/** Enlace blanco y subrayado para ir sobre las fotos de las pantallas de cuenta. */
export function AuthLink({ className, ...props }: LinkProps) {
  return <Link className={cn(authLinkClass, className)} {...props} />;
}
