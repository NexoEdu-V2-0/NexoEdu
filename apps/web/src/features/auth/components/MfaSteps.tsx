import { cn } from '@/lib/utils';

const TOTAL = 2;

/** Avance de la configuración: "Paso 1 de 2" con sus dos barritas. */
export function MfaSteps({ current }: { current: 1 | 2 }) {
  return (
    <div className="flex flex-col items-center gap-2 text-sm font-semibold text-white/85 wide:text-base">
      <div aria-hidden="true" className="flex gap-1.5">
        {Array.from({ length: TOTAL }, (_, index) => (
          <span
            key={index}
            className={cn(
              'h-[5px] w-11 rounded-full',
              index < current ? 'bg-white' : 'bg-white/30',
            )}
          />
        ))}
      </div>
      Paso {current} de {TOTAL}
    </div>
  );
}
