import { CampaignOrigin } from '@nexoedu/shared';
import { Megaphone } from 'lucide-react';
import { useEffect } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { useBreadcrumbEntity } from '@/layouts/AppLayout';
import { isMissingRecord, toastApiError } from '@/lib/api/errors';
import { useCampaign } from '../api';
import { hasStarted } from '../campaign-form.rules';
import { campaignsPath } from '../campaigns.rules';
import { CampaignForm } from './CampaignForm';

/**
 * Pantalla del formulario: con `id` edita y sin él crea. Espera la campaña y los
 * catálogos para que el formulario abra ya lleno.
 */
export function CampaignFormView({ origin, id = '' }: { origin: CampaignOrigin; id?: string }) {
  const catalogs = useCatalogs();
  const campaign = useCampaign(origin, id);
  const editing = id !== '';
  useBreadcrumbEntity(campaign.data?.title);
  const district = origin === CampaignOrigin.DISTRICT;
  // Solo mira la carga de la campaña; los errores al guardar los maneja el formulario.
  const missing = isMissingRecord(campaign.error);
  const error = catalogs.error ?? campaign.error;

  useEffect(() => {
    if (error && !missing) toastApiError(error);
  }, [error, missing]);

  const title = editing ? 'Editar campaña' : district ? 'Nueva campaña distrital' : 'Nueva campaña';
  const intro = district
    ? 'Llega a las instituciones del alcance que elijas. Los campos con * son obligatorios.'
    : 'Los estudiantes que cumplan los criterios la verán en Mis campañas. Los campos con * son obligatorios.';
  const started = hasStarted(campaign.data, new Date());

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={title}
        // Quien edita viene del detalle y vuelve a él; quien crea vuelve a la lista.
        // Si la campaña no existe no hay detalle al cual volver.
        back={
          editing && !missing
            ? { to: `${campaignsPath(origin)}/${id}`, label: 'Volver a la campaña' }
            : { to: campaignsPath(origin), label: 'Campañas' }
        }
        meta={
          <span className="wrap-anywhere">
            {campaign.data ? `${campaign.data.title}${started ? ' · ya empezó' : ''}` : intro}
          </span>
        }
      />
      {missing ? (
        <EmptyState
          icon={<Megaphone />}
          title="No encontramos esta campaña"
          description="Puede que el enlace esté mal."
        />
      ) : error ? (
        <EmptyState
          title="No pudimos abrir el formulario"
          description="Revisa tu conexión e intenta de nuevo."
          action={
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                if (catalogs.isError) void catalogs.refetch();
                if (campaign.isError) void campaign.refetch();
              }}
            >
              Reintentar
            </Button>
          }
        />
      ) : catalogs.data && (!editing || campaign.data) ? (
        <CampaignForm origin={origin} catalogs={catalogs.data} campaign={campaign.data} />
      ) : (
        <div className="flex flex-col gap-5" aria-label="Cargando formulario">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}
    </div>
  );
}
