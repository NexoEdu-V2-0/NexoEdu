/** Propiedades de {@link ImportProgressBar}. */
export interface ImportProgressBarProps {
  /** Qué se está midiendo, para lectores de pantalla. */
  label: string;
  /** Avance de 0 a 100. */
  progress: number;
}

/** Barra de avance de una carga, con el porcentaje debajo. */
export function ImportProgressBar({ label, progress }: ImportProgressBarProps) {
  return (
    <div className="flex flex-col gap-2">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="h-2.5 overflow-hidden rounded-full bg-border-subtle"
      >
        <div
          className="h-full bg-baq-green-600 transition-[width] duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="text-sm text-text-muted">{progress} %</p>
    </div>
  );
}
