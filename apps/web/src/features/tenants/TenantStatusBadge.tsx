import type { TenantStatus } from '@nexoedu/shared';
import { Badge } from '@/components/ui/badge';
import { TENANT_STATUS_LABELS } from './tenants.rules';

// Verde listo, amarillo esperando, rojo hay que actuar, gris apagado.
const VARIANTS = {
  PROVISIONING: 'yellow',
  ACTIVE: 'green',
  ERROR: 'red',
  INACTIVE: 'secondary',
} as const satisfies Record<TenantStatus, string>;

/**
 * Chip con el estado de un colegio.
 *
 * @param props.status Estado del colegio.
 */
export function TenantStatusBadge({ status }: { status: TenantStatus }) {
  return <Badge variant={VARIANTS[status]}>{TENANT_STATUS_LABELS[status]}</Badge>;
}
