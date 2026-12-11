import { TenantStatus } from '@nexoedu/shared';
import { ArrowLeftIcon } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useRetryProvisioning, useTenant } from '@/features/tenants/api';
import { TenantStatusBadge } from '@/features/tenants/TenantStatusBadge';
import { formatTenantDate } from '@/features/tenants/tenants.rules';
import type { TenantAdmin } from '@/features/tenants/types';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';

const ADMIN_STATUS_LABELS: Record<TenantAdmin['status'], string> = {
  PENDING_ACTIVATION: 'Invitación pendiente',
  ACTIVE: 'Activo',
  DISABLED: 'Desactivado',
};

/**
 * Detalle de un colegio para el superadmin (`/superadmin/schools/:id`).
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

  const backLink = (
    <Link to="/superadmin/schools" className={buttonVariants({ variant: 'ghost' })}>
      <ArrowLeftIcon aria-hidden="true" />
      Volver a colegios
    </Link>
  );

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
        action={backLink}
      />
    );
  }

  const school = tenant.data;
  const details = [
    { label: 'Código DANE', value: school.daneCode },
    { label: 'Localidad', value: school.locality.name },
    { label: 'Estudiantes', value: school.studentCount.toLocaleString('es-CO') },
    { label: 'Versión del schema', value: school.schemaVersion ?? 'Sin migraciones todavía' },
    { label: 'Registrado', value: formatTenantDate(school.createdAt) },
  ];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div>{backLink}</div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {school.name}
            <TenantStatusBadge status={school.status} />
          </CardTitle>
          {school.status === TenantStatus.PROVISIONING ? (
            <CardDescription>
              Estamos preparando el espacio del colegio. Esta página se actualiza sola.
            </CardDescription>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {school.status === TenantStatus.ERROR ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-lg border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700 sm:flex-row sm:items-center sm:justify-between"
            >
              <span>{school.provisioningError ?? 'La preparación del colegio falló.'}</span>
              <Button onClick={handleRetry} disabled={retry.isPending}>
                {retry.isPending ? 'Reintentando…' : 'Reintentar'}
              </Button>
            </div>
          ) : null}

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {details.map((detail) => (
              <div key={detail.label}>
                <dt className="text-xs text-text-secondary">{detail.label}</dt>
                <dd className="text-sm font-medium break-words">{detail.value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Administradores</CardTitle>
        </CardHeader>
        <CardContent>
          {school.admins.length === 0 ? (
            <p className="text-sm text-text-secondary">
              Este colegio aún no tiene administradores.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {school.admins.map((admin) => (
                <li
                  key={admin.id}
                  className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="break-all">{admin.email}</span>
                  <span className="text-text-secondary">{ADMIN_STATUS_LABELS[admin.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
