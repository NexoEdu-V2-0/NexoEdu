import { Check, Send, ShieldCheck, Smartphone, Unlink, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Propiedades de {@link StatusIcon}. */
export interface StatusIconProps {
  /** `success` (listo), `warning` (el enlace ya no sirve), `sent` (correo enviado), `secure` (verificación en dos pasos) o `phone` (el celular). */
  tone: 'success' | 'warning' | 'sent' | 'secure' | 'phone';
  className?: string;
}

const TONES: Record<StatusIconProps['tone'], { color: string; Icon: LucideIcon }> = {
  success: { color: 'text-baq-green-300', Icon: Check },
  warning: { color: 'text-baq-yellow-300', Icon: Unlink },
  sent: { color: 'text-white', Icon: Send },
  secure: { color: 'text-white', Icon: ShieldCheck },
  phone: { color: 'text-white', Icon: Smartphone },
};

/**
 * Círculo grande con ícono que encabeza las pantallas de resultado de la cuenta
 * (activada, enlace vencido, correo enviado) y las de la verificación en dos pasos. Va sobre las fotos y es decorativo:
 * el título dice lo mismo.
 */
export function StatusIcon({ tone, className }: StatusIconProps) {
  const { color, Icon } = TONES[tone];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'auth-pop inline-flex size-21 items-center justify-center self-center rounded-full border border-white/30 bg-white/15 backdrop-blur-[14px] short:size-16 wide:size-24',
        color,
        className,
      )}
    >
      <Icon className="size-9 short:size-7 wide:size-10" />
    </span>
  );
}
