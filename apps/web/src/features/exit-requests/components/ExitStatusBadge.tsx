import type { ExitRequestStatus } from '@nexoedu/shared';
import { Badge } from '@/components/ui/badge';
import { EXIT_STATUS_VIEW } from '../exit-requests.rules';

/** Estado de una solicitud como badge, con texto (no solo color). */
export function ExitStatusBadge({ status }: { status: ExitRequestStatus }) {
  const view = EXIT_STATUS_VIEW[status];
  return <Badge variant={view.variant}>{view.label}</Badge>;
}
