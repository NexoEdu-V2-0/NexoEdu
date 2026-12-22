import { CampaignOrigin } from '@nexoedu/shared';
import { useParams } from 'react-router';
import { CampaignDetailView } from '@/features/campaigns/components/CampaignDetailView';

/** Detalle de una campaña del colegio (`/admin/campaigns/:id`). */
export function CampaignDetailPage() {
  const { id = '' } = useParams();
  return <CampaignDetailView key={id} origin={CampaignOrigin.INSTITUTIONAL} id={id} />;
}
