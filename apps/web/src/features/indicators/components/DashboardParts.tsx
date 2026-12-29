import { CalendarDays, FileSpreadsheet, RefreshCw, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Skeleton } from '@/components/ui/skeleton';
import { toastApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils';
import { useRecalculateIndicators } from '../api';
import { cutoffDelayDays, formatDay, PERIODS, type Period } from '../indicators.rules';

/**
 * De qué día son los números. Con más de un día de atraso va en amarillo, para
 * que nadie confunda un número viejo con uno de hoy.
 */
export function CutoffDate({ date }: { date: string | null }) {
  if (!date) {
    return (
      <p className="flex items-center gap-1.5 text-sm">
        <CalendarDays className="size-4" aria-hidden="true" />
        Aún no hay un corte de datos
      </p>
    );
  }
  const delay = cutoffDelayDays(date, new Date());
  if (delay > 1) {
    return (
      <p className="flex w-fit items-center gap-2 rounded-lg bg-baq-yellow-200 px-2.5 py-1.5 text-[13px] font-semibold text-baq-blue-600">
        <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
        Datos con corte al {formatDay(date)} · hace {delay} días
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1.5 text-sm">
      <CalendarDays className="size-4" aria-hidden="true" />
      Datos con corte al {formatDay(date)}
    </p>
  );
}

/** Selector de 30 días, 90 días o 1 año. */
export function PeriodFilter({
  value,
  onChange,
}: {
  value: Period;
  onChange: (period: Period) => void;
}) {
  return <SegmentedControl label="Periodo" options={PERIODS} value={value} onChange={onChange} />;
}

/** Botón "Exportar a Excel"; se bloquea mientras descarga para no pedirlo dos veces. */
export function ExportExcelButton({ download }: { download: () => Promise<void> }) {
  const [exporting, setExporting] = useState(false);

  async function exportExcel() {
    setExporting(true);
    try {
      await download();
    } catch (error) {
      toastApiError(error);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Button variant="accent" size="lg" disabled={exporting} onClick={exportExcel}>
      <FileSpreadsheet aria-hidden="true" />
      {exporting ? 'Exportando…' : 'Exportar a Excel'}
    </Button>
  );
}

/**
 * Botón "Actualizar" del tablero distrital: recalcula sin esperar a la medianoche.
 * Se bloquea mientras trabaja para no pedir dos cálculos a la vez.
 */
export function RecalculateButton() {
  const recalculate = useRecalculateIndicators();

  return (
    <Button
      variant="outline"
      size="lg"
      disabled={recalculate.isPending}
      onClick={() =>
        recalculate.mutate(undefined, {
          onSuccess: () =>
            toast.success('Tablero recargado', {
              description: 'Si algún número no cambió, recarga la página en un momento.',
            }),
          onError: toastApiError,
        })
      }
    >
      <RefreshCw className={cn(recalculate.isPending && 'animate-spin')} aria-hidden="true" />
      {recalculate.isPending ? 'Actualizando…' : 'Actualizar'}
    </Button>
  );
}

/** Esqueleto con la misma grilla del tablero. */
export function DashboardSkeleton() {
  return (
    <div aria-label="Cargando indicadores" className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <Skeleton key={item} className="h-34 rounded-[20px]" />
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-12">
        <Skeleton className="h-96 rounded-2xl xl:col-span-7" />
        <Skeleton className="h-96 rounded-2xl xl:col-span-5" />
      </div>
    </div>
  );
}
