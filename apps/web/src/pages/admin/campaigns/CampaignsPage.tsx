import { CampaignOrigin } from '@nexoedu/shared';
import { CampaignListView } from '@/features/campaigns/components/CampaignListView';

/** Campañas del colegio (`/admin/campaigns`). */
export function CampaignsPage() {
  return <CampaignListView origin={CampaignOrigin.INSTITUTIONAL} />;
}
