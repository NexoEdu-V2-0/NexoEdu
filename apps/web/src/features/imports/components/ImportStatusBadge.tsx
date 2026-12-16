import type { ImportStatus } from '@nexoedu/shared';
import { Badge } from '@/components/ui/badge';
import { IMPORT_STATUS_VIEW } from '../imports.rules';

/**
 * Estado de un lote como badge, con texto (no solo color).
 *
 * @param status Estado del lote.
 */
export function ImportStatusBadge({ status }: { status: ImportStatus }) {
  const view = IMPORT_STATUS_VIEW[status];
  return <Badge variant={view.variant}>{view.label}</Badge>;
}
