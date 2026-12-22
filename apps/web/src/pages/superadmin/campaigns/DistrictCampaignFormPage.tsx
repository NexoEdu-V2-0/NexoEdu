import { CampaignOrigin } from '@nexoedu/shared';
import { useParams } from 'react-router';
import { CampaignFormView } from '@/features/campaigns/components/CampaignFormView';

/** Crear o editar una campaña distrital (`/superadmin/campaigns/new` y `/superadmin/campaigns/:id/edit`). */
export function DistrictCampaignFormPage() {
  const { id } = useParams();
  // Con key, pasar de editar a crear no deja en pantalla los datos de la anterior.
  return <CampaignFormView key={id ?? 'new'} origin={CampaignOrigin.DISTRICT} id={id} />;
}
