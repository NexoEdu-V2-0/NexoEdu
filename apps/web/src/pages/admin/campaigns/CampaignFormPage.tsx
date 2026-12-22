import { CampaignOrigin } from '@nexoedu/shared';
import { useParams } from 'react-router';
import { CampaignFormView } from '@/features/campaigns/components/CampaignFormView';

/** Crear o editar una campaña del colegio (`/admin/campaigns/new` y `/admin/campaigns/:id/edit`). */
export function CampaignFormPage() {
  const { id } = useParams();
  // Con key, pasar de editar a crear no deja en pantalla los datos de la anterior.
  return <CampaignFormView key={id ?? 'new'} origin={CampaignOrigin.INSTITUTIONAL} id={id} />;
}
