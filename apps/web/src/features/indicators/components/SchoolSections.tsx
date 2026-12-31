import type { FreshnessLight, SchoolIndicators } from '@nexoedu/shared';
import { Briefcase, ChartColumn, ChevronRight, GraduationCap, Megaphone } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { CountUp } from '@/components/ui/intro-animation';
import { ProgressBar } from '@/components/ui/progress-bar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  countText,
  freshnessTotal,
  gradeLabel,
  LIGHT_CLASSES,
  LIGHTS,
  missingOf,
  OCCUPATION_CLASSES,
  OCCUPATION_TEXT,
  OCCUPATIONS,
  ratioOf,
  ratioText,
  respondentsOf,
  sortGrades,
} from '../indicators.rules';
import { DashboardSection } from './DashboardSection';
import { FreshnessBar, FreshnessLegend } from './FreshnessBar';
import { Ring } from './Ring';

const LINK_CLASSES =
  'rounded-sm font-semibold text-baq-blue-600 underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50';
const ACTION_LINK_CLASSES =
  'inline-flex min-h-11 items-center gap-1 rounded-sm font-semibold text-baq-green-600 underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50';

/** Participación en cada campaña del periodo, abiertas y cerradas. */
export function CampaignsCard({
  campaigns,
  className,
}: {
  campaigns: SchoolIndicators['campaigns'];
  className?: string;
}) {
  return (
    <DashboardSection
      title="Participación en campañas"
      icon={Megaphone}
      className={className}
      action={
        <Link to="/admin/campaigns" className={cn(ACTION_LINK_CLASSES, 'min-h-0 text-sm')}>
          Ver campañas
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      }
    >
      {campaigns.length === 0 ? (
        <p className="text-text-secondary">No hubo campañas en este periodo.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border-subtle">
          {campaigns.map(({ campaignId, title, origin, active, latest }) => {
            const ratio = ratioOf(latest.updated, latest.eligible);
            return (
              <li key={campaignId} className="flex items-center gap-4 py-3.5 first:pt-0 last:pb-0">
                <Ring
                  segments={[
                    { key: 'updated', ratio: ratio ?? 0, className: 'stroke-data-blue-4' },
                  ]}
                  value={ratioText(ratio)}
                  thickness={14}
                  className="size-16"
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* El admin no tiene detalle de las distritales, así que van sin enlace. */}
                    {origin === 'INSTITUTIONAL' ? (
                      <Link to={`/admin/campaigns/${campaignId}`} className={LINK_CLASSES}>
                        {title}
                      </Link>
                    ) : (
                      <span className="font-semibold">{title}</span>
                    )}
                    <Badge variant={origin === 'DISTRICT' ? 'blue' : 'gray'}>
                      {origin === 'DISTRICT' ? 'Distrital' : 'Institucional'}
                    </Badge>
                    {active ? null : <Badge variant="outline">Cerrada</Badge>}
                  </div>
                  <p className="text-sm text-text-secondary tabular-nums">
                    <strong className="text-baq-blue-600">
                      <CountUp text={countText(latest.updated)} />
                    </strong>{' '}
                    de {countText(latest.eligible)} actualizaron
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardSection>
  );
}

type Grade = SchoolIndicators['freshness']['byGrade'][number];

/** Columna de un grado: tres tramos, con el rojo arriba y el verde apoyado en la base. */
function GradeColumn({ grade }: { grade: Grade }) {
  const total = freshnessTotal(grade.counts);
  return (
    <li className="flex min-w-0 flex-1 flex-col items-center gap-2.5 text-[13px] font-semibold">
      <span className="tabular-nums">
        <CountUp text={ratioText(ratioOf(grade.counts.GREEN, total))} />
      </span>
      <div
        data-bar="up"
        aria-hidden="true"
        className="flex h-45 w-8.5 max-w-full flex-col-reverse gap-0.5"
      >
        {LIGHTS.map((light: FreshnessLight) =>
          grade.counts[light] > 0 ? (
            <span
              key={light}
              className={cn('min-h-1 rounded-md', LIGHT_CLASSES[light])}
              style={{ flexGrow: grade.counts[light], flexBasis: 0 }}
            />
          ) : null,
        )}
      </div>
      <span className="text-text-secondary">{gradeLabel(grade.value)}</span>
    </li>
  );
}

/** Semáforo de cada grado, para ver cuál está peor. */
export function GradesCard({
  grades,
  className,
}: {
  grades: SchoolIndicators['freshness']['byGrade'];
  className?: string;
}) {
  // Del 0° al 11° en las columnas; egresados y "sin dato" van aparte.
  const sorted = sortGrades(grades);
  const isExtra = (grade: Grade) => grade.value === 'alumni' || grade.value === 'unknown';
  const school = sorted.filter((grade) => !isExtra(grade)).reverse();
  const extra = sorted.filter(isExtra).reverse();

  return (
    <DashboardSection
      title="Vigencia por grado"
      icon={ChartColumn}
      className={className}
      action={<FreshnessLegend />}
    >
      {/* En pantalla ancha, columnas; en el celular no caben y van como barras. */}
      <div className="hidden items-stretch gap-2 md:flex">
        <ul className="flex min-w-0 flex-[12] gap-2">
          {school.map((grade) => (
            <GradeColumn key={grade.value} grade={grade} />
          ))}
        </ul>
        {extra.length > 0 ? (
          <ul className="flex flex-[1.6] gap-2 border-l border-dashed border-border-strong pl-4">
            {extra.map((grade) => (
              <GradeColumn key={grade.value} grade={grade} />
            ))}
          </ul>
        ) : null}
      </div>
      <ul className="flex flex-col gap-2 md:hidden">
        {sorted.map(({ value, counts }) => {
          const total = freshnessTotal(counts);
          return (
            <li
              key={value}
              className="grid min-h-5.5 grid-cols-[76px_minmax(0,1fr)_44px] items-center gap-2.5 text-sm"
            >
              <span className="font-semibold">{gradeLabel(value)}</span>
              <FreshnessBar counts={counts} total={total} className="h-2.5" />
              <span className="text-right text-[13px] text-text-secondary tabular-nums">
                {ratioText(ratioOf(counts.GREEN, total))}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-[13px] text-text-secondary">
        El número es el % actualizado de cada grado.
      </p>
    </DashboardSection>
  );
}

/** Avance de Graduados por grupo, para saber a qué director de grupo llamar. */
export function GraduatesGroupsCard({
  graduates,
  followUpPath,
  className,
}: {
  graduates: SchoolIndicators['graduates'];
  /** Seguimiento en vivo de Graduados: el tablero no muestra nombres. */
  followUpPath: string;
  className?: string;
}) {
  const { eligible, updated } = graduates.latest;
  const ratio = ratioOf(updated, eligible);
  return (
    <DashboardSection title="Graduados por grupo" icon={GraduationCap} className={className}>
      <div className="flex flex-col items-center gap-3 border-b border-border-subtle pb-4">
        <Ring
          segments={[{ key: 'updated', ratio: ratio ?? 0, className: 'stroke-baq-yellow-500' }]}
          value={ratioText(ratio)}
          caption="cumplieron"
          className="size-36"
        />
        <p className="text-sm text-text-secondary tabular-nums">
          {countText(updated)} de {countText(eligible)} estudiantes, faltan{' '}
          {countText(missingOf(eligible, updated) ?? 0)}
        </p>
      </div>
      <ul className="flex flex-col gap-3.5">
        {graduates.byGroup.map(({ value, counts }) => {
          const name = value === 'unknown' ? 'Sin grupo' : value;
          return (
            <li
              key={value}
              className="grid grid-cols-[minmax(40px,max-content)_minmax(0,1fr)_72px] items-center gap-3 text-sm"
            >
              <span className="flex min-h-10 items-center justify-center rounded-[10px] bg-baq-yellow-100 px-1.5 font-brand font-semibold">
                {name}
              </span>
              <ProgressBar
                value={(ratioOf(counts.updated, counts.eligible) ?? 0) * 100}
                label={`Grupo ${name}`}
                tone="yellow"
              />
              <span className="text-right tabular-nums">
                <strong>
                  <CountUp text={countText(counts.updated)} />
                </strong>{' '}
                de {countText(counts.eligible)}
              </span>
            </li>
          );
        })}
      </ul>
      <Link to={followUpPath} className={cn(ACTION_LINK_CLASSES, 'mt-auto self-start')}>
        Ver quiénes faltan
        <ChevronRight className="size-4" aria-hidden="true" />
      </Link>
    </DashboardSection>
  );
}

/** Ocupación de los egresados, con filtro por año de grado. */
export function OccupationCard({
  occupation,
  className,
}: {
  occupation: SchoolIndicators['alumniOccupation'];
  className?: string;
}) {
  const [year, setYear] = useState('');
  // El filtro es solo de esta tarjeta: la API ya manda todos los años. Si al
  // cambiar de periodo el año elegido ya no está, se vuelve al total.
  const selected = occupation.byGraduationYear.find((item) => item.value === year);
  const counts = selected?.counts ?? occupation.latest;
  const respondents = respondentsOf(counts) ?? 0;
  const total = respondents + counts.UNKNOWN;
  const yearLabel = (value: string) => (value === 'unknown' ? 'Sin dato' : value);

  return (
    <DashboardSection
      title="Ocupación de egresados"
      icon={Briefcase}
      className={className}
      description={`${countText(total)} egresados · ${ratioText(ratioOf(respondents, total))} respondió`}
      action={
        occupation.byGraduationYear.length > 0 ? (
          <Select value={selected ? year : ''} onValueChange={(value) => setYear(value ?? '')}>
            <SelectTrigger aria-label="Año de grado" className="w-full sm:w-40">
              <SelectValue>{selected ? `Año ${yearLabel(year)}` : 'Todos los años'}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Todos los años</SelectItem>
              {[...occupation.byGraduationYear].reverse().map(({ value }) => (
                <SelectItem key={value} value={value}>
                  {yearLabel(value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : undefined
      }
    >
      <div data-bar aria-hidden="true" className="flex h-5 gap-0.5 overflow-hidden rounded-md">
        {OCCUPATIONS.map((key) =>
          counts[key] > 0 ? (
            <span
              key={key}
              className={cn('rounded-md', OCCUPATION_CLASSES[key])}
              style={{ flexGrow: counts[key], flexBasis: 0 }}
            />
          ) : null,
        )}
      </div>
      <ul className="grid grid-cols-2 gap-2.5">
        {OCCUPATIONS.map((key) => (
          <li key={key} className="rounded-xl bg-bg-canvas p-3.5">
            <span className="flex items-center gap-2 text-[13px] font-semibold">
              <span
                aria-hidden="true"
                className={cn('size-2.5 shrink-0 rounded-full', OCCUPATION_CLASSES[key])}
              />
              {OCCUPATION_TEXT[key]}
            </span>
            <span className="mt-1.5 flex flex-wrap items-baseline gap-x-2 tabular-nums">
              <strong className="font-brand text-[28px] leading-tight font-semibold">
                <CountUp text={ratioText(ratioOf(counts[key], respondents))} />
              </strong>
              <span className="text-[13px] text-text-secondary">
                {countText(counts[key])} egresados
              </span>
            </span>
          </li>
        ))}
      </ul>
      {/* Aparte: no entra en el 100 % de las otras cuatro. */}
      <p className="flex justify-between gap-2.5 border-t border-border-subtle pt-3 text-text-secondary tabular-nums">
        {OCCUPATION_TEXT.UNKNOWN}
        <strong className="text-baq-blue-600">{countText(counts.UNKNOWN)}</strong>
      </p>
    </DashboardSection>
  );
}
