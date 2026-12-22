import { CampaignOrigin } from '@nexoedu/shared';
import { useParams } from 'react-router';
import { CampaignDetailView } from '@/features/campaigns/components/CampaignDetailView';

/** Detalle de una campaña distrital (`/superadmin/campaigns/:id`). */
export function DistrictCampaignDetailPage() {
  const { id = '' } = useParams();
  return <CampaignDetailView key={id} origin={CampaignOrigin.DISTRICT} id={id} />;
}
