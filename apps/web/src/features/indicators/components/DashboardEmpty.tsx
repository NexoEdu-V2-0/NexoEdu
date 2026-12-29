import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Card } from '@/components/ui/card';

/** Dibujo de un anillo y tres barras: lo que se verá cuando haya datos. */
function ChartsIllustration() {
  return (
    <svg aria-hidden="true" viewBox="0 0 200 140" className="h-35 w-50">
      <circle cx="100" cy="72" r="66" className="fill-baq-green-50" />
      <g fill="none" strokeWidth="11" strokeLinecap="round">
        <path d="M72 42a33 33 0 1 1-28 51" className="stroke-baq-green-600" />
        <path d="M39 76a33 33 0 0 1 11-27" className="stroke-baq-yellow-500" />
      </g>
      <rect x="122" y="78" width="16" height="36" rx="7" className="fill-data-blue-2" />
      <rect x="144" y="58" width="16" height="56" rx="7" className="fill-data-blue-4" />
      <rect x="166" y="36" width="16" height="78" rx="7" className="fill-data-blue-5" />
      <circle cx="130" cy="32" r="5" className="fill-baq-yellow-500" />
      <circle cx="24" cy="36" r="4" className="fill-baq-green-200" />
    </svg>
  );
}

/** Tablero del colegio antes del primer cálculo de indicadores. */
export function DashboardEmpty() {
  return (
    <Card className="items-center gap-3 px-6 py-14 text-center">
      <ChartsIllustration />
      <h3 className="mt-2 font-brand text-xl font-semibold text-baq-blue-600">
        Todavía no hay indicadores
      </h3>
      <p className="max-w-lg text-[15px] leading-normal text-text-secondary">
        Los números se calculan una vez al día con los datos de tus estudiantes. Cuando pase el
        primer cálculo, aquí verás el semáforo, las campañas y los egresados.
      </p>
      <Link
        to="/admin/students"
        className="inline-flex min-h-11 items-center gap-1 rounded-sm font-semibold text-baq-green-600 underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Ir a Estudiantes
        <ChevronRight className="size-4" aria-hidden="true" />
      </Link>
    </Card>
  );
}
