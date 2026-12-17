import type { UserStatus } from '@nexoedu/shared';
import { Badge } from '@/components/ui/badge';

const BADGES = {
  ACTIVE: { label: 'Activo', variant: 'green' },
  PENDING_ACTIVATION: { label: 'Pendiente de activación', variant: 'blue' },
  DISABLED: { label: 'Desactivado', variant: 'gray' },
} as const satisfies Record<UserStatus, { label: string; variant: string }>;

/**
 * Estado de la cuenta de un administrador de colegio, con color y texto.
 *
 * @param props.status Estado de la cuenta.
 */
export function AdminStatusBadge({ status }: { status: UserStatus }) {
  const { label, variant } = BADGES[status];
  return <Badge variant={variant}>{label}</Badge>;
}
