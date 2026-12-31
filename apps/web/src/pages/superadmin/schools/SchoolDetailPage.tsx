import { TenantStatus, type TenantDetail } from '@nexoedu/shared';
import { Eye, Pencil } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { OpenSupportDialog } from '@/features/support/components/OpenSupportDialog';
import { useRetryProvisioning, useTenant } from '@/features/tenants/api';
import { EditSchoolDialog } from '@/features/tenants/components/EditSchoolDialog';
import { SchoolAdminsSection } from '@/features/tenants/components/SchoolAdminsSection';
import { SchoolStatusSection } from '@/features/tenants/components/SchoolStatusSection';
import { TenantStatusBadge } from '@/features/tenants/TenantStatusBadge';
import { useBreadcrumbEntity } from '@/layouts/AppLayout';
import { isMissingRecord, toastApiError } from '@/lib/api/errors';
import { formatBogotaDate } from '@/lib/dates';

/**
 * Detalle de un colegio para el superadmin (`/superadmin/schools/:id`), según
 * la vista ColAdmins: datos del colegio, sus administradores (HU-24F) y edición y
 * estado del colegio (HU-25F).
 *
 * Mientras el colegio se prepara la página se refresca sola; si la preparación
 * falló muestra el motivo y el botón "Reintentar".
 */
export function SchoolDetailPage() {
  const { id = '' } = useParams();
  const tenant = useTenant(id);
  const retry = useRetryProvisioning();
  const [editing, setEditing] = useState(false);
  const [openingSupport, setOpeningSupport] = useState(false);

  useBreadcrumbEntity(tenant.data?.name);

  // Si el colegio no existe hay pantalla propia; los demás errores van como toast.
  const notFound = isMissingRecord(tenant.error);
  useEffect(() => {
    if (tenant.error && !notFound) toastApiError(tenant.error);
  }, [tenant.error, notFound]);

  function handleRetry() {
    retry.mutate(id, {
      onSuccess: () => toast.success('Volvimos a preparar la institución.'),
      onError: toastApiError,
    });
  }

  if (tenant.isPending) {
    return (
      <div className="flex flex-col gap-3" aria-label="Cargando institución">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (tenant.isError) {
    return (
      <EmptyState
        title={notFound ? 'No encontramos esta institución' : 'No pudimos cargar la institución'}
        description={notFound ? 'Puede que el enlace esté mal escrito.' : 'Intenta de nuevo.'}
        action={
          <Link to="/superadmin/schools" className={buttonVariants({ variant: 'outline' })}>
            Volver a instituciones
          </Link>
        }
      />
    );
  }

  const school = tenant.data;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        back={{ to: '/superadmin/schools', label: 'Instituciones' }}
        title={school.name}
        meta={
          <>
            <TenantStatusBadge status={school.status} />
            <span>
              DANE {school.daneCode} · {school.locality.name}
            </span>
          </>
        }
        actions={
          <>
            {/* La API solo abre el acceso a un colegio activo. */}
            {school.status === TenantStatus.ACTIVE ? (
              <Button variant="outline" size="lg" onClick={() => setOpeningSupport(true)}>
                <Eye aria-hidden="true" />
                Ver como institución
              </Button>
            ) : null}
            <Button size="lg" onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" />
              Editar datos
            </Button>
          </>
        }
      />

      <div className="flex w-full flex-col gap-5">
        {school.status === TenantStatus.PROVISIONING ? (
          <Callout tone="info">
            Estamos preparando el espacio de la institución. Esta página se actualiza sola.
          </Callout>
        ) : null}

        {school.status === TenantStatus.ERROR ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <Callout
              tone="danger"
              title="La preparación de la institución falló."
              className="flex-1"
            >
              {school.provisioningError ?? 'Intenta de nuevo.'}
            </Callout>
            <Button size="lg" onClick={handleRetry} disabled={retry.isPending}>
              {retry.isPending ? 'Reintentando…' : 'Reintentar'}
            </Button>
          </div>
        ) : null}

        <SectionCard title="Datos de la institución">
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

        <SchoolStatusSection school={school} />
      </div>

      <EditSchoolDialog school={school} open={editing} onOpenChange={setEditing} />
      <OpenSupportDialog school={school} open={openingSupport} onOpenChange={setOpeningSupport} />
    </div>
  );
}

/** Filas de "Datos del colegio". */
function schoolDetails(school: TenantDetail): { label: string; value: ReactNode }[] {
  return [
    { label: 'Código DANE', value: school.daneCode },
    { label: 'Localidad', value: school.locality.name },
    { label: 'Barrio', value: school.neighborhood.name },
    { label: 'Rector(a)', value: school.principalName ?? '—' },
    { label: 'Dirección', value: school.address ?? '—' },
    { label: 'Teléfono', value: school.phone ?? '—' },
    { label: 'Correo de contacto', value: school.email ?? '—' },
    { label: 'Sitio web', value: school.website ? <WebsiteLink url={school.website} /> : '—' },
    {
      label: 'Estudiantes',
      // Inactivo, la API no los cuenta y manda 0: mostrarlo haría creer que se borraron.
      value:
        school.status === TenantStatus.INACTIVE ? '—' : school.studentCount.toLocaleString('es-CO'),
    },
    { label: 'Registrada', value: formatBogotaDate(school.createdAt) },
  ];
}

/** Enlace al sitio del colegio. La API solo guarda direcciones http o https. */
function WebsiteLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="text-baq-blue-600 underline underline-offset-4"
    >
      {url}
    </a>
  );
}
