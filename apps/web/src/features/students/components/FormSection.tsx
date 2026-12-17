import type { ReactNode } from 'react';
import { SectionCard } from '@/components/ui/section-card';

/** Sección del formulario con sus campos en dos columnas (una en el celular). */
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SectionCard title={title}>
      <div className="grid items-start gap-4 *:min-w-0 sm:grid-cols-2">{children}</div>
    </SectionCard>
  );
}
