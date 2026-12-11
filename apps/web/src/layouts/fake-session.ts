import { Role, type SessionUser } from '@nexoedu/shared';

// TODO(T1.10): quitar este archivo y usar useSession() cuando exista la sesión real.
// Mientras tanto el layout se arma con un superadmin de mentira (datos ficticios).
export const fakeSessionUser: SessionUser = {
  id: '00000000-0000-0000-0000-000000000000',
  email: 'superadmin@nexoedu.test',
  role: Role.SUPER_ADMIN,
  tenantId: null,
  tenantName: null,
  mustConsent: false,
};
