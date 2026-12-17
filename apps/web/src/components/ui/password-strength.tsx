import { passwordStrength, type PasswordStrength as Level } from '@/lib/auth/password.rules';
import { cn } from '@/lib/utils';

const LEVELS: Record<Exclude<Level, 'empty'>, { label: string; bars: number; color: string }> = {
  weak: { label: 'Débil', bars: 1, color: 'bg-danger-700' },
  fair: { label: 'Aceptable', bars: 2, color: 'bg-baq-yellow-600' },
  good: { label: 'Buena', bars: 3, color: 'bg-baq-green-400' },
  strong: { label: 'Fuerte', bars: 4, color: 'bg-baq-green-600' },
};

/**
 * Indicador de seguridad de la contraseña: cuatro barras y el nivel en texto
 * (no solo color, por accesibilidad). No aparece hasta que la persona escribe.
 *
 * @param props.password La contraseña que se está escribiendo.
 */
export function PasswordStrength({ password }: { password: string }) {
  const level = passwordStrength(password);
  if (level === 'empty') return null;
  const { label, bars, color } = LEVELS[level];

  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((bar) => (
          <span
            key={bar}
            className={cn('h-1.5 rounded-full', bar <= bars ? color : 'bg-baq-blue-100')}
          />
        ))}
      </div>
      <p className="w-36 text-right text-[13px] text-muted-foreground">
        Seguridad: <span className="font-semibold text-text-secondary">{label}</span>
      </p>
    </div>
  );
}
