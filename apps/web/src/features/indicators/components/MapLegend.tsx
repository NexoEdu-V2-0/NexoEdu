import { cn } from '@/lib/utils';
import { INDICATOR_SCALES, type MapIndicator } from '../district.rules';

/** Leyenda del mapa: las cinco clases del indicador, lo oculto y lo que no tiene datos. */
export function MapLegend({ indicator }: { indicator: MapIndicator }) {
  const { title, labels, classes } = INDICATOR_SCALES[indicator];
  const items = [
    ...labels.map((label, index) => ({ label, className: classes[index] })),
    {
      label: 'Menos de 5',
      className:
        'bg-[repeating-linear-gradient(45deg,var(--color-baq-blue-300)_0_2px,var(--color-baq-blue-50)_2px_6px)]',
    },
    { label: 'Sin datos', className: 'border-dashed bg-baq-blue-50' },
  ];
  return (
    <div className="flex flex-col gap-2 text-[13px]">
      <p className="font-semibold">{title}</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-text-secondary md:flex-col">
        {items.map(({ label, className }) => (
          <li key={label} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn('h-3.5 w-5 rounded-[3px] border border-baq-blue-300', className)}
            />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
