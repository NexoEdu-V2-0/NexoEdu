import { Card } from '@/components/ui/card';
import type { NeighborhoodRow } from '../district.rules';
import { NeighborhoodTable } from './NeighborhoodTable';

/** Indicadores por barrio de residencia. */
export function NeighborhoodsCard({ rows }: { rows: NeighborhoodRow[] }) {
  return (
    <Card className="gap-0 py-0 text-[15px]">
      <div className="border-b border-border-subtle p-5">
        <h2 className="font-brand text-xl font-semibold text-baq-blue-600">Por barrio</h2>
        <p className="mt-1 text-text-secondary">Según el barrio donde vive cada estudiante.</p>
      </div>
      {/* TODO(T4.3): el mapa va aquí y esta tabla queda como su otra vista. */}
      <NeighborhoodTable rows={rows} />
      <p className="border-t border-border-subtle px-5 py-3 text-[13px] text-text-secondary">
        Los conteos de 1 a 4 salen como «menos de 5» y su porcentaje como «—», para proteger los
        datos de menores.
      </p>
    </Card>
  );
}
