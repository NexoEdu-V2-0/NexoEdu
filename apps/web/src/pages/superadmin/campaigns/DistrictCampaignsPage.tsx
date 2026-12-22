import { CampaignOrigin } from '@nexoedu/shared';
import { CampaignListView } from '@/features/campaigns/components/CampaignListView';

/** Campañas distritales (`/superadmin/campaigns`). */
export function DistrictCampaignsPage() {
  return <CampaignListView origin={CampaignOrigin.DISTRICT} />;
}
