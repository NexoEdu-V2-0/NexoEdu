import { SectionCard } from '@/components/ui/section-card';
import { cn } from '@/lib/utils';

/** Un dato con su etiqueta. Sin valor se muestra una raya. */
export interface DataItem {
  label: string;
  value: string | null | undefined;
  /** Ocupa las dos columnas; para valores largos como el correo. */
  wide?: boolean;
}

/** Tarjeta de solo lectura con datos en dos columnas (una en el celular). */
export function DataCard({ title, items }: { title: string; items: DataItem[] }) {
  return (
    <SectionCard title={title}>
      <dl className="grid gap-x-5 gap-y-3.5 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.label} className={cn('min-w-0', item.wide && 'sm:col-span-2')}>
            <dt className="text-sm text-text-muted">{item.label}</dt>
            <dd className="mt-0.5 font-medium wrap-anywhere">{item.value || '—'}</dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}
