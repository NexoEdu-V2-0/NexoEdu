import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLocation, useNavigationType } from 'react-router';
import { BrandStripe } from '@/components/ui/brand-stripe';
import { cn } from '@/lib/utils';
import type { BACK_STATE } from './back-state';

/** Propiedades de {@link AuthScreen}. */
export interface AuthScreenProps {
  title: string;
  description?: ReactNode;
  /** Ícono de estado (`StatusIcon`). Si viene, la pantalla va centrada y sin la franja. */
  icon?: ReactNode;
  /** Muestra el botón redondo "Volver". */
  onBack?: () => void;
  /** Hacia dónde se desliza al entrar. Sin valor, sale de la navegación entre rutas. */
  direction?: 'forward' | 'back';
  children?: ReactNode;
}

/**
 * Contenido de una pantalla de cuenta dentro de `AuthLayout`: título, texto y lo
 * que venga debajo, con la entrada escalonada del diseño. Si se llega desde otra
 * pantalla de cuenta, además se desliza hacia el lado que corresponde.
 */
export function AuthScreen({
  title,
  description,
  icon,
  onBack,
  direction,
  children,
}: AuthScreenProps) {
  const { state } = useLocation();
  const navigationType = useNavigationType();
  const cameBack = (state as typeof BACK_STATE | null)?.back === true;
  const isBack = direction ? direction === 'back' : cameBack;
  const isForward = direction ? direction === 'forward' : !cameBack && navigationType === 'PUSH';

  return (
    <>
      {/* Fuera de la parte animada: en el celular va arriba, a la altura del logo. */}
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          aria-label="Volver"
          className="absolute top-5 left-6 inline-flex size-11 items-center justify-center rounded-full border border-white/35 bg-white/15 text-white backdrop-blur-[14px] transition-colors outline-none hover:bg-white/25 focus-visible:ring-3 focus-visible:ring-white/55 lg:static lg:mb-[18px] wide:size-12"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
      ) : null}

      <div
        className={cn(
          'auth-stagger flex flex-col gap-[18px] short:gap-3 shorter:gap-2.5 wide:gap-6',
          isForward && 'auth-forward',
          isBack && 'auth-back',
          icon && 'text-center',
        )}
      >
        {icon ?? <BrandStripe variant="red" thickness={6} className="w-27 rounded lg:hidden" />}
        <h1 className="text-[32px] leading-[1.12] short:text-[27px] shorter:text-2xl wide:text-[40px]">
          {title}
        </h1>
        {description ? (
          <p className="text-base leading-[1.55] text-white/85 short:text-sm short:leading-snug wide:text-lg">
            {description}
          </p>
        ) : null}
        {children}
      </div>
    </>
  );
}
