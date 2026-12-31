import type { CampaignCategory, CampaignDetail, CampaignOrigin } from '@nexoedu/shared';
import { Lock, Tag } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  CAMPAIGN_CATEGORY_LABELS,
  CAMPAIGN_ORIGIN_LABELS,
  CAMPAIGN_STATUS_VIEW,
  campaignDisplayStatus,
} from '../campaigns.rules';

/** Chip de origen: "Distrital · Alcaldía" (azul oscuro) o "Institucional". */
export function CampaignOriginBadge({ origin }: { origin: CampaignOrigin }) {
  return (
    <Badge variant={origin === 'DISTRICT' ? 'default' : 'blue'}>
      {CAMPAIGN_ORIGIN_LABELS[origin]}
    </Badge>
  );
}

/** Estado de la campaña; "Programada" sale de la fecha de inicio. */
export function CampaignStatusBadge({
  campaign,
}: {
  campaign: Pick<CampaignDetail, 'status' | 'startsAt'>;
}) {
  const status = campaignDisplayStatus(campaign, new Date());
  const view = CAMPAIGN_STATUS_VIEW[status];
  return (
    <Badge variant={view.badge} className={status === 'DRAFT' ? 'border-dashed' : undefined}>
      {status === 'CLOSED' ? <Lock aria-hidden="true" /> : null}
      {view.label}
    </Badge>
  );
}

/** Tipo de la campaña: "Salud", "Empleo"… */
export function CampaignCategoryBadge({ category }: { category: CampaignCategory }) {
  return (
    <Badge variant="outline">
      <Tag aria-hidden="true" />
      {CAMPAIGN_CATEGORY_LABELS[category]}
    </Badge>
  );
}

/** Chip de Graduados, que no la crea el colegio. */
export function SystemCampaignBadge() {
  return (
    <Badge variant="green">
      <Lock aria-hidden="true" />
      Campaña del sistema
    </Badge>
  );
}
