import { Map as MapIcon, Table2, X } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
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
import { DashboardSection } from './DashboardSection';
import { MapLegend } from './MapLegend';
import { NeighborhoodSummary } from './NeighborhoodSummary';
import { NeighborhoodTable } from './NeighborhoodTable';

// Leaflet solo lo usa este mapa: así no se descarga en el resto de la app.
const NeighborhoodMap = lazy(() =>
  import('./NeighborhoodMap').then((module) => ({ default: module.NeighborhoodMap })),
);

const VIEWS = [
  {
    value: 'map',
    label: (
      <>
        <MapIcon aria-hidden="true" />
        Mapa
      </>
    ),
  },
  {
    value: 'table',
    label: (
      <>
        <Table2 aria-hidden="true" />
        Tabla
      </>
    ),
  },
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
    <DashboardSection
      title="Mapa por barrio"
      icon={MapIcon}
      description="Según el barrio donde vive cada estudiante. Pasa el cursor por un barrio o tócalo para ver sus números."
      action={<SegmentedControl label="Ver como" options={VIEWS} value={view} onChange={setView} />}
    >
      {/* El mapa y la tabla van de borde a borde de la tarjeta. */}
      <div className="-mx-5 flex flex-col md:-mx-6">
        {view === 'map' ? (
          // key: con otra localidad, el barrio elegido puede ya no estar.
          <MapView key={localityId} rows={rows} />
        ) : (
          <NeighborhoodTable rows={rows} />
        )}
      </div>
      <p className="text-[13px] text-text-secondary">
        Los conteos de 1 a 4 salen como «menos de 5» y su porcentaje como «—», para proteger los
        datos de menores.
      </p>
    </DashboardSection>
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
      <div className="flex flex-wrap items-end gap-4 px-5 pb-4 md:px-6">
        <div className="flex w-full flex-col gap-1.5 sm:w-auto">
          <span aria-hidden="true" className="text-[13px] font-semibold text-text-secondary">
            Indicador
          </span>
          <SegmentedControl
            label="Indicador"
            options={INDICATORS}
            value={indicator}
            onChange={setIndicator}
            className="flex-wrap"
          />
        </div>
        <div className="flex w-full flex-col gap-1.5 sm:w-52">
          <span aria-hidden="true" className="text-[13px] font-semibold text-text-secondary">
            Ir a un barrio
          </span>
          <Select value={selected ?? ''} onValueChange={(value) => goTo(value ?? '')}>
            <SelectTrigger aria-label="Ir a un barrio" className="w-full data-[size=default]:h-11">
              <SelectValue>{row?.name ?? 'Todos los barrios'}</SelectValue>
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
      </div>
      <div className="relative border-y border-border-subtle">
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
        {/* En pantalla ancha flotan sobre el mapa; en el celular van debajo, para no taparlo. */}
        <div className="border-t border-border-subtle px-5 py-4 md:absolute md:bottom-3 md:left-3 md:z-10 md:rounded-xl md:border md:bg-white md:p-3.5 md:shadow-card">
          <MapLegend indicator={indicator} />
        </div>
        {row ? (
          <div className="relative border-t border-border-subtle p-5 md:absolute md:top-3 md:right-3 md:z-10 md:w-72 md:rounded-xl md:border md:bg-white md:shadow-card">
            <Button
              variant="ghost"
              size="icon-lg"
              className="absolute top-2 right-2"
              aria-label="Cerrar la ficha del barrio"
              onClick={() => goTo('')}
            >
              <X aria-hidden="true" />
            </Button>
            <NeighborhoodSummary row={row} />
            {withoutShape ? (
              <p className="mt-3 text-[13px] text-text-secondary">
                La Alcaldía todavía no publica los límites de este barrio, así que no sale en el
                mapa.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );
}
