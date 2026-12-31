import { cn } from '@/lib/utils';

const TONES = {
  green: 'bg-baq-green-600',
  blue: 'bg-data-blue-4',
  yellow: 'bg-baq-yellow-500',
};

/** Propiedades de {@link ProgressBar}. */
export interface ProgressBarProps {
  /** Avance de 0 a 100; lo que se salga se recorta. */
  value: number;
  /** Qué mide la barra, para el lector de pantalla. */
  label: string;
  /** Azul cuando el verde se podría leer como "va bien" (comparaciones de los tableros). */
  tone?: 'green' | 'blue' | 'yellow';
  className?: string;
}

/** Barra de avance (tope de campañas, avance de Graduados, participación). */
export function ProgressBar({ value, label, tone = 'green', className }: ProgressBarProps) {
  const percent = Math.min(100, Math.max(0, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className={cn('h-2.5 w-full overflow-hidden rounded-full bg-baq-blue-100', className)}
    >
      <div
        data-bar
        className={cn('h-full rounded-full', TONES[tone])}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
