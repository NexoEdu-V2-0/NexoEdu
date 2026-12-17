import { TenantStatus, type TenantDetail } from '@nexoedu/shared';
import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { useRetryProvisioning, useTenant } from '@/features/tenants/api';
import { SchoolAdminsSection } from '@/features/tenants/components/SchoolAdminsSection';
import { TenantStatusBadge } from '@/features/tenants/TenantStatusBadge';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { formatBogotaDate } from '@/lib/dates';

/**
 * Detalle de un colegio para el superadmin (`/superadmin/schools/:id`), según
 * la vista ColAdmins: datos del colegio y sus administradores (HU-24F).
 *
 * Mientras el colegio se prepara la página se refresca sola; si la preparación
 * falló muestra el motivo y el botón "Reintentar".
 */
export function SchoolDetailPage() {
  const { id = '' } = useParams();
  const tenant = useTenant(id);
  const retry = useRetryProvisioning();

  // Un 404 tiene su propia pantalla; los demás errores van como toast.
  const notFound = tenant.error instanceof ApiError && tenant.error.status === 404;
  useEffect(() => {
    if (tenant.error && !notFound) toastApiError(tenant.error);
  }, [tenant.error, notFound]);

  function handleRetry() {
    retry.mutate(id, {
      onSuccess: () => toast.success('Volvimos a preparar el colegio.'),
      onError: toastApiError,
    });
  }

  if (tenant.isPending) {
    return (
      <div className="flex flex-col gap-3" aria-label="Cargando colegio">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (tenant.isError) {
    return (
      <EmptyState
        title={notFound ? 'No encontramos este colegio' : 'No pudimos cargar el colegio'}
        description={notFound ? 'Puede que el enlace esté mal escrito.' : 'Intenta de nuevo.'}
        action={
          <Link to="/superadmin/schools" className={buttonVariants({ variant: 'outline' })}>
            Volver a colegios
          </Link>
        }
      />
    );
  }

  const school = tenant.data;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        back={{ to: '/superadmin/schools', label: 'Colegios' }}
        title={school.name}
        meta={
          <>
            <TenantStatusBadge status={school.status} />
            <span>
              DANE {school.daneCode} · {school.locality.name}
            </span>
          </>
        }
      />

      <div className="flex w-full max-w-[1040px] flex-col gap-5">
        {school.status === TenantStatus.PROVISIONING ? (
          <Callout tone="info">
            Estamos preparando el espacio del colegio. Esta página se actualiza sola.
          </Callout>
        ) : null}

        {school.status === TenantStatus.ERROR ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <Callout tone="danger" title="La preparación del colegio falló." className="flex-1">
              {school.provisioningError ?? 'Intenta de nuevo.'}
            </Callout>
            <Button size="lg" onClick={handleRetry} disabled={retry.isPending}>
              {retry.isPending ? 'Reintentando…' : 'Reintentar'}
            </Button>
          </div>
        ) : null}

        <SectionCard title="Datos del colegio">
          <dl className="grid grid-cols-1 gap-x-5 gap-y-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {schoolDetails(school).map((detail) => (
              <div key={detail.label} className="min-w-0">
                <dt className="text-sm text-text-muted">{detail.label}</dt>
                <dd className="mt-0.5 font-medium wrap-anywhere">{detail.value}</dd>
              </div>
            ))}
          </dl>
        </SectionCard>

        <SchoolAdminsSection
          tenantId={school.id}
          tenantName={school.name}
          admins={school.admins}
          tenantActive={school.status === TenantStatus.ACTIVE}
        />
      </div>
    </div>
  );
}

/**
 * Filas de "Datos del colegio". El barrio solo sale si la API lo manda
 * (`neighborhood` es pendiente back, DEBT.md).
 */
function schoolDetails(school: TenantDetail): { label: string; value: string }[] {
  return [
    { label: 'Código DANE', value: school.daneCode },
    { label: 'Localidad', value: school.locality.name },
    ...(school.neighborhood ? [{ label: 'Barrio', value: school.neighborhood.name }] : []),
    { label: 'Estudiantes', value: school.studentCount.toLocaleString('es-CO') },
    { label: 'Versión del schema', value: school.schemaVersion ?? 'Sin migraciones todavía' },
    { label: 'Registrado', value: formatBogotaDate(school.createdAt) },
  ];
}
