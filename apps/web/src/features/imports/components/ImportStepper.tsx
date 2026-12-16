import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

const STEPS = ['Plantilla', 'Archivo', 'Revisión', 'Confirmación'] as const;

/**
 * Pasos de la carga. En escritorio es la fila de círculos del diseño; en el
 * celular, una línea de texto ("Paso 3 de 4 · Revisión") para que quepa en 360 px.
 *
 * @param current Paso actual (1 a 4), o 5 cuando todo terminó.
 */
export function ImportStepper({ current }: { current: number }) {
  const label = STEPS[Math.min(current, STEPS.length) - 1];
  return (
    <>
      <p className="font-semibold text-text-secondary sm:hidden">
        {current > STEPS.length
          ? 'Carga terminada'
          : `Paso ${current} de ${STEPS.length} · ${label}`}
      </p>
      <ol aria-label="Pasos de la carga" className="hidden items-center sm:flex">
        {STEPS.map((step, index) => {
          const number = index + 1;
          const done = number < current;
          const active = number === current;
          const last = number === STEPS.length;
          return (
            <li
              key={step}
              className={cn('flex items-center', last ? 'flex-none' : 'flex-1')}
              aria-current={active ? 'step' : undefined}
            >
              <span
                className={cn(
                  'm-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full border-2 font-bold',
                  done && 'border-baq-green-500 bg-baq-green-500 text-white',
                  active && 'border-baq-blue-600 bg-baq-blue-600 text-white',
                  !done && !active && 'border-border-strong bg-white text-text-muted',
                )}
              >
                {done ? <Check className="size-4" aria-label="Hecho" /> : number}
              </span>
              <span
                className={cn(
                  'ml-2 whitespace-nowrap',
                  done && 'font-semibold text-baq-green-700',
                  active && 'font-bold text-baq-blue-600',
                  !done && !active && 'font-semibold text-text-muted',
                )}
              >
                {step}
              </span>
              {last ? null : (
                <span
                  aria-hidden="true"
                  className={cn(
                    'mx-3 h-[3px] min-w-6 flex-1 rounded-sm',
                    done ? 'bg-baq-green-500' : 'bg-border-subtle',
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
