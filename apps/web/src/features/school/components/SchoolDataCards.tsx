import { Globe, Lock, Mail, MapPin, Pencil, Phone, UserRound, type LucideIcon } from 'lucide-react';
import type { SchoolInfo } from '@nexoedu/shared';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import { formatTenantDate } from '@/features/tenants/tenants.rules';
import { cn } from '@/lib/utils';
import { isWebUrl } from '../school.rules';
import type { MySchool } from '../types';

/**
 * Datos de contacto del colegio.
 *
 * @param props.onEdit Abre la edición; sin él (modo soporte o estudiante) no hay botón.
 * @param props.hideMissing Oculta los datos vacíos en vez de mostrar "Sin registrar".
 */
export function ContactCard({
  school,
  onEdit,
  hideMissing = false,
}: {
  school: Pick<SchoolInfo, 'principalName' | 'address' | 'phone' | 'email' | 'website'>;
  onEdit?: () => void;
  hideMissing?: boolean;
}) {
  const rows = [
    {
      icon: UserRound,
      tone: 'bg-baq-blue-50 text-baq-blue-500',
      label: 'Rector(a)',
      value: school.principalName,
    },
    {
      icon: MapPin,
      tone: 'bg-baq-green-50 text-baq-green-700',
      label: 'Dirección',
      value: school.address,
    },
    {
      icon: Phone,
      tone: 'bg-baq-yellow-100 text-baq-yellow-800',
      label: 'Teléfono',
      value: school.phone,
    },
    {
      icon: Mail,
      tone: 'bg-baq-blue-50 text-baq-blue-500',
      label: 'Correo de contacto',
      value: school.email,
    },
    {
      icon: Globe,
      tone: 'bg-baq-green-50 text-baq-green-700',
      label: 'Sitio web',
      value: school.website,
      link: true,
    },
  ];

  return (
    <Card className="gap-4 rounded-2xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-brand text-xl font-semibold text-baq-blue-600">Datos de contacto</h2>
        {onEdit ? (
          <Button type="button" variant="accent" size="lg" onClick={onEdit}>
            <Pencil aria-hidden="true" />
            Editar
          </Button>
        ) : null}
      </div>
      <dl className="divide-y divide-border-subtle">
        {rows
          .filter((row) => !hideMissing || row.value)
          .map((row) => (
            <ContactRow key={row.label} {...row} />
          ))}
      </dl>
    </Card>
  );
}

function ContactRow({
  icon: Icon,
  tone,
  label,
  value,
  link = false,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  value: string | null;
  link?: boolean;
}) {
  return (
    <div className="flex items-center gap-3.5 py-3">
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-xl',
          value ? tone : 'bg-bg-subtle text-text-muted',
        )}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <dt className="text-sm text-text-muted">{label}</dt>
        <dd className={cn('wrap-anywhere', value ? 'font-semibold' : 'text-text-muted')}>
          {link && value && isWebUrl(value) ? (
            <a
              href={value}
              target="_blank"
              rel="noreferrer"
              className="text-baq-green-800 underline"
            >
              {value}
            </a>
          ) : (
            (value ?? 'Sin registrar')
          )}
        </dd>
      </div>
    </div>
  );
}

/** Datos que administra la Secretaría: el colegio solo los lee. */
export function OfficialDataCard({ school }: { school: MySchool }) {
  return (
    <Card className="gap-4 rounded-2xl p-6">
      <div>
        <div className="flex items-center gap-2.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-baq-blue-50 text-baq-blue-500">
            <Lock className="size-5" aria-hidden="true" />
          </span>
          <h2 className="font-brand text-xl font-semibold text-baq-blue-600">Datos oficiales</h2>
        </div>
        <p className="mt-1 text-sm text-text-secondary">
          Los administra la Secretaría de Educación.
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
        <OfficialItem label="Nombre" value={school.name} wide />
        <OfficialItem label="Código DANE" value={school.daneCode} />
        <OfficialItem label="Barrio" value={school.neighborhood.name} />
        <OfficialItem label="Localidad" value={school.locality.name} wide />
        <OfficialItem label="Registrada" value={formatTenantDate(school.createdAt)} wide />
      </dl>
      <Callout tone="info">
        ¿Hay un dato errado? Pide el cambio a la Secretaría de Educación.
      </Callout>
    </Card>
  );
}

function OfficialItem({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={cn('min-w-0', wide && 'col-span-2')}>
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd className="font-semibold wrap-anywhere">{value}</dd>
    </div>
  );
}
