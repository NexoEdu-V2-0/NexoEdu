import { CONTEXTUAL_ACCESS_DURATION_MINUTES } from '@nexoedu/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Clock, Eye, LogOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { setSupportRejectedListener } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { setSupportAccess, type SupportAccess } from '@/lib/support/support-store';
import { cn } from '@/lib/utils';
import { closeSupportAccess } from '../api';
import { EXPIRING_SECONDS, formatCountdown, secondsLeft } from '../support.rules';

/**
 * Aviso fijo del modo soporte: qué colegio se ve, cuánto queda y cómo salir.
 * Al vencer, o si la API ya no acepta el acceso, saca a la persona solo.
 */
export function SupportBanner({ access }: { access: SupportAccess }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [seconds, setSeconds] = useState(() => secondsLeft(access.expiresAt, new Date()));
  // Vencer y recibir un 403 pueden pasar a la vez: se sale una sola vez.
  const leaving = useRef(false);

  const leave = useCallback(async () => {
    if (leaving.current) return false;
    leaving.current = true;
    // Primero la ruta y después el acceso: al revés, la sección del colegio se
    // cerraría y mandaría al inicio en vez de volver al detalle del colegio.
    await navigate(`/superadmin/schools/${access.tenantId}`, { replace: true, flushSync: true });
    flushSync(() => setSupportAccess(null));
    // Los datos del colegio no se quedan en memoria al salir.
    queryClient.removeQueries({ type: 'inactive' });
    return true;
  }, [access.tenantId, navigate, queryClient]);

  useEffect(() => {
    const timer = setInterval(async () => {
      const left = secondsLeft(access.expiresAt, new Date());
      setSeconds(left);
      if (left === 0 && (await leave())) {
        toast.info('Terminó el modo soporte', {
          description: `Pasaron los ${CONTEXTUAL_ACCESS_DURATION_MINUTES} minutos y volviste a ${access.tenantName}. Si necesitas seguir, abre un acceso nuevo.`,
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [access, leave]);

  useEffect(() => {
    setSupportRejectedListener(async () => {
      if (await leave()) {
        toast.info('Terminó el modo soporte', {
          description: `El acceso a ${access.tenantName} ya no está vigente. Si necesitas seguir, abre uno nuevo.`,
        });
      }
    });
    return () => setSupportRejectedListener(null);
  }, [access.tenantName, leave]);

  async function exit() {
    if (!(await leave())) return;
    // Aquí ya se salió; si la API falla, el acceso igual vence solo.
    closeSupportAccess().catch(toastApiError);
  }

  const expiring = seconds <= EXPIRING_SECONDS;
  return (
    <div
      role="region"
      aria-label="Modo soporte"
      className={cn(
        'flex min-h-13 items-center gap-x-3.5 gap-y-1 border-b px-4 py-2 text-baq-blue-600 lg:px-8',
        expiring ? 'border-danger-200 bg-danger-50' : 'border-baq-yellow-500 bg-baq-yellow-100',
      )}
    >
      <Eye
        className={cn('size-5 shrink-0', expiring ? 'text-danger-700' : 'text-baq-yellow-800')}
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-x-3.5 leading-snug sm:flex-row sm:items-center">
        <p className="min-w-0 flex-1 text-sm sm:text-[15px]">
          <strong className="font-brand font-semibold">Modo soporte</strong> · Ves{' '}
          <strong className="wrap-anywhere">{access.tenantName}</strong> como su administrador. Solo
          consulta.
        </p>
        <span className="flex shrink-0 items-center gap-1.5 text-sm whitespace-nowrap">
          <span className="text-text-secondary">{expiring ? 'Vence pronto' : 'Vence en'}</span>
          <span
            role="timer"
            aria-label="Tiempo restante del acceso"
            className={cn(
              'inline-flex items-center gap-1.5 font-bold tabular-nums',
              expiring && 'text-danger-700',
            )}
          >
            <Clock className="size-4" aria-hidden="true" />
            {formatCountdown(seconds)}
          </span>
        </span>
      </div>
      <Button size="lg" className="shrink-0" onClick={exit} aria-label="Salir del modo soporte">
        <LogOut aria-hidden="true" />
        {/* En un solo span: si no, el botón mete su espacio entre las dos partes. */}
        <span>
          Salir<span className="hidden sm:inline"> del modo soporte</span>
        </span>
      </Button>
    </div>
  );
}
