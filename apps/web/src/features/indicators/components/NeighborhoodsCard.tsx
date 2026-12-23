import { lazy, Suspense, useState } from 'react';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { INDICATOR_SCALES, type MapIndicator, type NeighborhoodRow } from '../district.rules';
import { useNeighborhoodShapes } from '../neighborhood-shapes';
import { MapLegend } from './MapLegend';
import { NeighborhoodSummary } from './NeighborhoodSummary';
import { NeighborhoodTable } from './NeighborhoodTable';

// Leaflet solo lo usa este mapa: así no se descarga en el resto de la app.
const NeighborhoodMap = lazy(() =>
  import('./NeighborhoodMap').then((module) => ({ default: module.NeighborhoodMap })),
);

const VIEWS = [
  { value: 'map', label: 'Mapa' },
  { value: 'table', label: 'Tabla' },
] as const;

const INDICATORS = (Object.keys(INDICATOR_SCALES) as MapIndicator[]).map((value) => ({
  value,
  label: INDICATOR_SCALES[value].label,
}));

/** Indicadores por barrio de residencia, en un mapa o en una tabla. */
export function NeighborhoodsCard({
  rows,
  localityId,
}: {
  rows: NeighborhoodRow[];
  /** Localidad del filtro: el mapa se acerca a ella. */
  localityId: number | null;
}) {
  const [view, setView] = useState<'map' | 'table'>('map');
  return (
    <Card className="gap-0 py-0 text-[15px]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle p-5">
        <div>
          <h2 className="font-brand text-xl font-semibold text-baq-blue-600">Mapa por barrio</h2>
          <p className="mt-1 text-text-secondary">Según el barrio donde vive cada estudiante.</p>
        </div>
        <SegmentedControl label="Ver como" options={VIEWS} value={view} onChange={setView} />
      </div>
      {view === 'map' ? (
        // key: con otra localidad, el barrio elegido puede ya no estar.
        <MapView key={localityId} rows={rows} />
      ) : (
        <NeighborhoodTable rows={rows} />
      )}
      <p className="border-t border-border-subtle px-5 py-3 text-[13px] text-text-secondary">
        Los conteos de 1 a 4 salen como «menos de 5» y su porcentaje como «—», para proteger los
        datos de menores.
      </p>
    </Card>
  );
}

function MapView({ rows }: { rows: NeighborhoodRow[] }) {
  const shapes = useNeighborhoodShapes();
  const [indicator, setIndicator] = useState<MapIndicator>('updated');
  const [selected, setSelected] = useState<string | null>(null);
  // Solo se acerca al elegir en la lista: al tocar el mapa ya se está viendo el barrio.
  const [focus, setFocus] = useState<string[]>([]);
  const row = rows.find(({ code }) => code === selected);

  if (shapes.isError) {
    return (
      <>
        <Callout tone="warning" className="m-5">
          No pudimos cargar el mapa. Aquí está la misma información en una tabla.
        </Callout>
        <NeighborhoodTable rows={rows} />
      </>
    );
  }

  const withoutShape =
    row !== undefined && shapes.data !== undefined && !shapes.data.some((s) => s.code === row.code);

  function goTo(code: string) {
    setSelected(code || null);
    setFocus(code ? [code] : []);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <SegmentedControl
          label="Indicador"
          options={INDICATORS}
          value={indicator}
          onChange={setIndicator}
          className="flex-wrap"
        />
        <Select value={selected ?? ''} onValueChange={(value) => goTo(value ?? '')}>
          <SelectTrigger
            aria-label="Ir a un barrio"
            className="w-full data-[size=default]:h-11 sm:w-60"
          >
            <SelectValue>{row?.name ?? 'Ir a un barrio'}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">Todos los barrios</SelectItem>
            {rows.map(({ code, name }) => (
              <SelectItem key={code} value={code}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_280px]">
        <Suspense fallback={<Skeleton className="h-85 w-full rounded-none sm:h-130" />}>
          {shapes.data ? (
            <NeighborhoodMap
              shapes={shapes.data}
              rows={rows}
              indicator={indicator}
              selected={selected}
              focus={focus}
              onSelect={setSelected}
            />
          ) : (
            <Skeleton className="h-85 w-full rounded-none sm:h-130" aria-label="Cargando el mapa" />
          )}
        </Suspense>
        <div className="flex flex-col gap-3 border-t border-border-subtle p-5 lg:border-t-0 lg:border-l">
          <NeighborhoodSummary row={row} />
          {withoutShape ? (
            <p className="text-[13px] text-text-secondary">
              La Alcaldía todavía no publica los límites de este barrio, así que no sale en el mapa.
            </p>
          ) : null}
        </div>
      </div>
      <div className="border-t border-border-subtle px-5 py-4">
        <MapLegend indicator={indicator} />
      </div>
    </>
  );
}
