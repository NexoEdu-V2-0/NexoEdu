import { CampaignOrigin, type CampaignDetail, type CatalogsResponse } from '@nexoedu/shared';
import {
  CalendarDays,
  Check,
  GraduationCap,
  MapPin,
  Pencil,
  School,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/section-card';
import { catalogName, STUDENT_STATUS_VIEW } from '@/features/students/students.rules';
import { ageRangeLabel, FIELD_GROUPS, formatCount, scopeLabel } from '../campaigns.rules';

/** Resumen de quién ve la campaña y qué datos se le piden. */
export function CampaignScopeCard({
  campaign,
  catalogs,
  eligible,
}: {
  campaign: CampaignDetail;
  catalogs: CatalogsResponse | undefined;
  /** Estudiantes que cumplen los criterios, si ya se sabe. */
  eligible?: number;
}) {
  const { criteria } = campaign;
  const localities = names(criteria.localityIds, catalogs?.localities);
  const neighborhoods = names(criteria.neighborhoodIds, catalogs?.neighborhoods);

  return (
    <SectionCard
      title="Alcance de la Campaña"
      description={
        eligible === undefined ? (
          'La ven los estudiantes que cumplen estos criterios.'
        ) : (
          <>
            La {eligible === 1 ? 've' : 'ven'}{' '}
            <strong className="text-baq-blue-600">
              {formatCount(eligible)} {eligible === 1 ? 'estudiante' : 'estudiantes'}
            </strong>{' '}
            que {eligible === 1 ? 'cumple' : 'cumplen'} estos criterios.
          </>
        )
      }
    >
      <dl className="grid gap-4 border-t border-border-subtle pt-4 sm:grid-cols-2 lg:grid-cols-4">
        {campaign.origin === CampaignOrigin.DISTRICT ? (
          <Item icon={School} label="Instituciones">
            <strong>{scopeLabel(campaign, catalogs?.localities)}</strong>
          </Item>
        ) : null}
        <Item icon={GraduationCap} label="Grados">
          <Chips
            items={criteria.grades?.map((code) => catalogName(catalogs?.grades, code))}
            empty="Todos"
          />
        </Item>
        <Item icon={Check} label="Estado">
          <Chips
            items={criteria.statuses?.map((status) => STUDENT_STATUS_VIEW[status].label)}
            empty="Todos"
            variant="green"
          />
          {criteria.readyToGraduate ? <Badge variant="green">Por graduarse</Badge> : null}
        </Item>
        <Item icon={Users} label="Género">
          <Chips
            items={criteria.genderCodes?.map((code) => catalogName(catalogs?.genders, code))}
            empty="Todos"
          />
        </Item>
        <Item icon={CalendarDays} label="Edad">
          <strong>{ageRangeLabel(criteria)}</strong>
        </Item>
        {localities.length > 0 ? (
          <Item icon={MapPin} label="Residencia">
            <Chips items={neighborhoods.length > 0 ? neighborhoods : localities} empty="Todas" />
          </Item>
        ) : null}
        <Item icon={Pencil} label="Datos que se piden">
          <Chips
            items={FIELD_GROUPS.filter(({ fields }) =>
              fields.some((field) => campaign.fieldsToUpdate.includes(field)),
            ).map(({ short }) => short)}
            empty="Ninguno"
          />
        </Item>
      </dl>
    </SectionCard>
  );
}

function names(ids: number[] = [], items: { id: number; name: string }[] = []): string[] {
  return ids.map((id) => items.find((item) => item.id === id)?.name ?? String(id));
}

function Item({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-sm font-medium text-text-secondary">
        <Icon className="size-4 text-baq-green-600" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-1.5 flex flex-wrap gap-1.5">{children}</dd>
    </div>
  );
}

function Chips({
  items = [],
  empty,
  variant = 'blue',
}: {
  items?: string[];
  empty: string;
  variant?: 'blue' | 'green';
}) {
  if (items.length === 0) return <strong>{empty}</strong>;
  return items.map((item) => (
    <Badge key={item} variant={variant}>
      {item}
    </Badge>
  ));
}
