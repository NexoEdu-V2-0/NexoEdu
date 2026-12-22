import { cn } from '@/lib/utils';

/** Propiedades de {@link ProgressBar}. */
export interface ProgressBarProps {
  /** Avance de 0 a 100; lo que se salga se recorta. */
  value: number;
  /** Qué mide la barra, para el lector de pantalla. */
  label: string;
  className?: string;
}

/** Barra de avance verde (tope de campañas, avance de Graduados). */
export function ProgressBar({ value, label, className }: ProgressBarProps) {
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
      <div className="h-full rounded-full bg-baq-green-600" style={{ width: `${percent}%` }} />
    </div>
  );
}
