import { cn } from '@/lib/utils';
import {
  INDICATOR_SCALES,
  indicatorValue,
  scaleStep,
  type MapIndicator,
  type NeighborhoodRow,
} from '../district.rules';
import { countText, ratioText } from '../indicators.rules';

const COLUMNS: { key: MapIndicator; header: string }[] = [
  { key: 'students', header: 'Estudiantes' },
  { key: 'updated', header: '% actualizados' },
  { key: 'neither', header: '% ni estudia ni trabaja' },
];

const HEAD_CLASSES =
  'sticky top-0 border-b border-border-subtle bg-baq-blue-50 px-3.5 py-2.5 font-semibold';

/** Tabla de calor por barrio: cada celda lleva el color de su escala. */
export function NeighborhoodTable({ rows }: { rows: NeighborhoodRow[] }) {
  return (
    // Con foco, para que quien usa teclado también pueda desplazarla.
    <div
      tabIndex={0}
      role="region"
      aria-label="Tabla por barrio"
      className="max-h-130 overflow-auto outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <table className="w-full min-w-100 sm:min-w-175 text-sm">
        <thead>
          <tr>
            <th scope="col" className={cn(HEAD_CLASSES, 'text-left')}>
              Barrio
            </th>
            <th scope="col" className={cn(HEAD_CLASSES, 'hidden text-left sm:table-cell')}>
              Localidad
            </th>
            {COLUMNS.map(({ key, header }) => (
              <th key={key} scope="col" className={cn(HEAD_CLASSES, 'text-right')}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-baq-blue-50">
              <th scope="row" className="px-3.5 py-2 text-left font-semibold">
                {row.name}
              </th>
              <td className="hidden px-3.5 py-2 text-text-secondary sm:table-cell">
                {row.locality}
              </td>
              {COLUMNS.map(({ key }) => {
                const value = row.students === 0 ? null : indicatorValue(row, key);
                return (
                  <td
                    key={key}
                    className={cn(
                      'px-3.5 py-2 text-right tabular-nums',
                      value !== null && INDICATOR_SCALES[key].classes[scaleStep(key, value)],
                    )}
                  >
                    {key === 'students' ? countText(row.students) : ratioText(row[key])}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
