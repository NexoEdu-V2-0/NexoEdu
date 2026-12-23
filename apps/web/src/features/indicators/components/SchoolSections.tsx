import type { SchoolIndicators } from '@nexoedu/shared';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import { SectionCard } from '@/components/ui/section-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  countText,
  freshnessTotal,
  gradeLabel,
  missingOf,
  OCCUPATION_TEXT,
  OCCUPATIONS,
  ratioOf,
  ratioText,
  respondentsOf,
  sortGrades,
} from '../indicators.rules';
import { FreshnessBar, FreshnessLegend } from './FreshnessBar';

const LINK_CLASSES =
  'rounded-sm font-semibold text-baq-blue-600 underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50';

/** Participación en cada campaña del periodo, abiertas y cerradas. */
export function CampaignsCard({
  campaigns,
  className,
}: {
  campaigns: SchoolIndicators['campaigns'];
  className?: string;
}) {
  return (
    <SectionCard
      title="Participación en campañas"
      className={className}
      action={
        <Link to="/admin/campaigns" className={LINK_CLASSES}>
          Ver campañas
        </Link>
      }
    >
      {campaigns.length === 0 ? (
        <p className="text-text-secondary">No hubo campañas en este periodo.</p>
      ) : (
        <ul className="flex flex-col gap-4.5">
          {campaigns.map(({ campaignId, title, origin, active, latest }) => {
            const ratio = ratioOf(latest.updated, latest.eligible);
            return (
              <li key={campaignId} className="flex flex-col gap-2">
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
                  <span className="ml-auto text-sm text-text-secondary tabular-nums">
                    <strong className="text-baq-blue-600">{countText(latest.updated)}</strong> de{' '}
                    {countText(latest.eligible)} · {ratioText(ratio)}
                  </span>
                </div>
                <ProgressBar value={(ratio ?? 0) * 100} label={title} tone="blue" />
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[13px] text-text-secondary">
        Actualizaron sus datos sobre los que la campaña alcanza. Las campañas cerradas salen con su
        último valor.
      </p>
    </SectionCard>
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
  return (
    <SectionCard title="Vigencia por grado" className={className}>
      <FreshnessLegend />
      <ul className="flex flex-col gap-1.5">
        {sortGrades(grades).map(({ value, counts }) => {
          const total = freshnessTotal(counts);
          return (
            <li
              key={value}
              className="grid min-h-5.5 grid-cols-[78px_minmax(0,1fr)_44px] items-center gap-2.5 text-sm"
            >
              <span className="font-semibold">{gradeLabel(value)}</span>
              <FreshnessBar counts={counts} total={total} className="h-3.5 rounded" />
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
    </SectionCard>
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
  return (
    <SectionCard title="Campaña Graduados por grupo" className={className}>
      <p className="flex flex-wrap items-baseline gap-2.5 text-text-secondary">
        <strong className="font-brand text-[28px] font-semibold text-baq-blue-600">
          {countText(updated)} de {countText(eligible)}
        </strong>
        cumplieron · faltan {countText(missingOf(eligible, updated) ?? 0)}
      </p>
      <ul className="flex flex-col gap-3.5">
        {graduates.byGroup.map(({ value, counts }) => {
          const name = value === 'unknown' ? 'Sin grupo' : value;
          return (
            <li
              key={value}
              className="grid grid-cols-[72px_minmax(0,1fr)_72px] items-center gap-3 text-sm"
            >
              <span className="font-bold wrap-anywhere">{name}</span>
              <ProgressBar
                value={(ratioOf(counts.updated, counts.eligible) ?? 0) * 100}
                label={`Grupo ${name}`}
              />
              <span className="text-right tabular-nums">
                <strong>{countText(counts.updated)}</strong> de {countText(counts.eligible)}
              </span>
            </li>
          );
        })}
      </ul>
      <Link
        to={followUpPath}
        className={`${LINK_CLASSES} inline-flex min-h-11 items-center gap-1 self-start`}
      >
        Ver quiénes faltan
        <ChevronRight className="size-4" aria-hidden="true" />
      </Link>
    </SectionCard>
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
    <SectionCard
      title="Ocupación de egresados"
      className={className}
      description={`${countText(total)} egresados · ${ratioText(ratioOf(respondents, total))} respondió`}
      action={
        occupation.byGraduationYear.length > 0 ? (
          <Select value={selected ? year : ''} onValueChange={(value) => setYear(value ?? '')}>
            <SelectTrigger aria-label="Año de grado" className="w-full sm:w-44">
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
      <ul className="flex flex-col gap-3">
        {OCCUPATIONS.map((key) => {
          const ratio = ratioOf(counts[key], respondents);
          return (
            <li key={key} className="flex flex-col gap-1">
              <span className="flex justify-between gap-2.5 font-semibold tabular-nums">
                {OCCUPATION_TEXT[key]}
                <span>{ratioText(ratio)}</span>
              </span>
              <div aria-hidden="true" className="h-4 overflow-hidden rounded bg-baq-blue-100">
                <div
                  className="h-full rounded bg-baq-blue-500"
                  style={{ width: `${(ratio ?? 0) * 100}%` }}
                />
              </div>
            </li>
          );
        })}
        {/* Aparte: no entra en el 100 % de las otras cuatro. */}
        <li className="flex justify-between gap-2.5 border-t border-dashed border-border-subtle pt-2.5 font-semibold text-text-secondary tabular-nums">
          {OCCUPATION_TEXT.UNKNOWN}
          <span>{countText(counts.UNKNOWN)}</span>
        </li>
      </ul>
    </SectionCard>
  );
}
