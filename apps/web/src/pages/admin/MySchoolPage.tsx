import { School, Upload } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useMySchool, useSchoolLogo } from '@/features/school/api';
import { EditContactDialog } from '@/features/school/components/EditContactDialog';
import { LogoDialog } from '@/features/school/components/LogoDialog';
import { ContactCard, OfficialDataCard } from '@/features/school/components/SchoolDataCards';
import { hasMissingContact } from '@/features/school/school.rules';
import { TenantStatusBadge } from '@/features/tenants/TenantStatusBadge';
import { useReadOnly, useViewedUser } from '@/lib/support/use-support-mode';

/**
 * "Mi institución" (`/admin/school`): el admin ve los datos de su colegio, edita el
 * contacto y sube el logo. El superadmin en modo soporte solo mira.
 */
export function MySchoolPage() {
  const user = useViewedUser();
  const readOnly = useReadOnly();
  const tenantId = user?.tenantId ?? null;
  const logo = useSchoolLogo(tenantId);
  const school = useMySchool(tenantId, readOnly);
  const [dialog, setDialog] = useState<'logo' | 'contact' | null>(null);

  const data = school.data;
  const name = data?.name ?? user?.tenantName ?? 'Tu institución';
  const logoUrl = logo.data?.logoUrl ?? null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Mi institución"
        meta={<p>Los datos con los que aparece tu institución en NexoEdu.</p>}
      />

      {logo.isPending || school.isPending ? (
        <div aria-label="Cargando tu institución" className="flex flex-col gap-5">
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      ) : logo.isError || school.isError ? (
        <EmptyState
          title="No pudimos cargar tu institución"
          description="Intenta de nuevo en un momento."
          action={
            <Button
              variant="outline"
              onClick={() => {
                void logo.refetch();
                void school.refetch();
              }}
            >
              Intentar de nuevo
            </Button>
          }
        />
      ) : (
        <>
          {data && !readOnly && hasMissingContact(data) ? (
            <Callout tone="warning">
              Completa los datos de contacto. Así la Secretaría y las familias pueden ubicar tu
              institución.
            </Callout>
          ) : null}

          <Card className="flex-row flex-wrap items-center gap-6 rounded-2xl p-6">
            <span className="flex size-28 shrink-0 items-center justify-center rounded-2xl bg-bg-subtle">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Logo actual de la institución"
                  className="size-full object-contain p-3"
                />
              ) : (
                <School className="size-12 text-text-muted" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-[1_1_240px]">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-brand text-2xl font-semibold wrap-anywhere text-baq-blue-600">
                  {name}
                </h2>
                {data ? <TenantStatusBadge status={data.status} /> : null}
              </div>
              {data ? (
                <p className="text-[15px] text-text-secondary">
                  DANE {data.daneCode} · {data.locality.name}
                </p>
              ) : null}
              {logoUrl ? null : (
                <p className="mt-2 font-semibold text-baq-blue-600">
                  Tu institución aún no tiene logo
                </p>
              )}
              <p className="mt-1 text-[13px] text-text-muted">
                El logo lo ven tus estudiantes en su menú y la Secretaría en la lista de
                instituciones.
              </p>
            </div>
            {readOnly ? null : (
              <Button
                type="button"
                variant="accent"
                size="lg"
                className="w-full sm:w-auto"
                onClick={() => setDialog('logo')}
              >
                <Upload aria-hidden="true" />
                {logoUrl ? 'Cambiar logo' : 'Subir logo'}
              </Button>
            )}
          </Card>

          {data ? (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
              <ContactCard
                school={data}
                onEdit={readOnly ? undefined : () => setDialog('contact')}
              />
              <OfficialDataCard school={data} />
            </div>
          ) : (
            <Callout tone="info">
              Los datos de contacto y los datos oficiales todavía no se pueden ver aquí. Pídelos a
              la Secretaría de Educación.
            </Callout>
          )}

          {dialog === 'logo' ? (
            <LogoDialog
              tenantId={tenantId}
              schoolName={name}
              daneCode={data?.daneCode}
              hasLogo={!!logoUrl}
              onClose={() => setDialog(null)}
            />
          ) : null}
          {dialog === 'contact' && data ? (
            <EditContactDialog tenantId={tenantId} school={data} onClose={() => setDialog(null)} />
          ) : null}
        </>
      )}
    </div>
  );
}
