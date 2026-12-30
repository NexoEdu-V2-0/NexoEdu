import { Role } from '@nexoedu/shared';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Outlet,
  useLocation,
  useNavigate,
  useNavigationType,
  useOutletContext,
} from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { breadcrumbsFor } from '@/components/layout/nav-items';
import { NotificationBell } from '@/features/notifications/components/NotificationBell';
import { useSchoolLogo } from '@/features/school/api';
import { SupportBanner } from '@/features/support/components/SupportBanner';
import { useSession } from '@/lib/auth/session';
import { useSupportAccess, useViewedUser } from '@/lib/support/use-support-mode';

/** Contexto para que una página detalle ponga su nombre en la miga de pan. */
export interface BreadcrumbOutletContext {
  /** Define la etiqueta de la entidad actual (nombre del colegio, estudiante o archivo). */
  setEntityLabel: (label: string | undefined) => void;
}

/** Hook para que las páginas de detalle publiquen su nombre en el breadcrumb. */
export function useBreadcrumbEntity(label: string | undefined) {
  const context = useOutletContext<BreadcrumbOutletContext | null>();

  useEffect(() => {
    if (!context) return;
    context.setEntityLabel(label);
    return () => context.setEntityLabel(undefined);
  }, [label, context]);
}

/**
 * Marco de todas las páginas privadas: conecta `AppShell` con la sesión y la
 * ruta. Se mantiene dentro de `RequireAuth`, así que aquí siempre hay sesión.
 */
export function AppLayout() {
  const { logout } = useSession();
  const user = useViewedUser();
  const support = useSupportAccess();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const lastPath = useRef(pathname);

  // Al entrar a otra pantalla se empieza desde arriba. Con "atrás" no, porque el
  // navegador vuelve solo a donde estaba, y los filtros no cambian la ruta.
  useLayoutEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [pathname, navigationType]);

  const [entity, setEntity] = useState<{ path: string; label?: string }>({ path: pathname });
  const setEntityLabel = useCallback(
    (label: string | undefined) => setEntity({ path: pathname, label }),
    [pathname],
  );
  const outletContext = useMemo<BreadcrumbOutletContext>(
    () => ({ setEntityLabel }),
    [setEntityLabel],
  );

  const logo = useSchoolLogo(user?.tenantId ?? null);

  // RequireAuth ya lo garantiza; esto es solo para que TypeScript lo sepa.
  if (!user) return null;

  // Con colegio se muestra su marca; sin colegio (superadmin), la de la Alcaldía.
  // Un colegio sin logo lleva el ícono genérico, nunca el de otra entidad.
  const school = user.tenantName;
  const institutionLabel = school ?? 'Alcaldía de Barranquilla';
  const currentEntity = entity.path === pathname ? entity.label : undefined;
  // El estudiante ve su nombre arriba: la vista es personal, no del colegio.
  const ownerLabel =
    user.role === Role.STUDENT ? (user.displayName ?? institutionLabel) : institutionLabel;
  const breadcrumbs = breadcrumbsFor(user.role, pathname, ownerLabel, currentEntity);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <AppShell
      user={user}
      onLogout={handleLogout}
      institutionLabel={institutionLabel}
      organizationIsotipo={school ? (logo.data?.logoUrl ?? null) : undefined}
      organizationSubtitle={school ? 'Institución educativa' : undefined}
      breadcrumbs={breadcrumbs}
      // Sin aceptar la política, la API responde 403 a todo lo demás.
      // En modo soporte tampoco: serían las del superadmin en la pantalla de un colegio.
      actions={user.mustConsent || support ? null : <NotificationBell />}
      banner={support ? <SupportBanner key={support.expiresAt} access={support} /> : null}
    >
      <Outlet context={outletContext} />
    </AppShell>
  );
}
