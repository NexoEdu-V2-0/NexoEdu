import { ErrorCode } from '@nexoedu/shared';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MfaPasswordDialog } from '@/features/auth/components/MfaPasswordDialog';
import { ApiError, renewSession } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { setPendingMfaSetup } from '@/lib/auth/mfa-memory';
import { MFA_SETUP_PATH } from '@/lib/auth/redirect.rules';
import { useSession } from '@/lib/auth/session';
import { SUPPORT_EMAIL } from '@/lib/support';
import { cn } from '@/lib/utils';

/**
 * "Verificación en dos pasos" en el menú de la cuenta (`/account/mfa`, HU-17F), solo
 * para el superadmin: dice si está activa y deja configurarla. No se desactiva desde
 * aquí: lo hace soporte, para que no pueda quitarla quien se robe una sesión.
 */
export function MfaPage() {
  const { user, startSession } = useSession();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const active = user?.mfaEnabled === true;

  function startSetup(otpauthUrl: string) {
    setPendingMfaSetup({ from: 'account', otpauthUrl });
    navigate(MFA_SETUP_PATH);
  }

  async function handleError(error: unknown) {
    toastApiError(error);
    if (!(error instanceof ApiError) || error.code !== ErrorCode.MFA_ALREADY_ENABLED) return;
    // Se activó desde otra pestaña: traemos la sesión al día para mostrarlo.
    setConfirming(false);
    const renewed = await renewSession();
    if (renewed) startSession(renewed);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Verificación en dos pasos"
        meta="Una segunda llave para entrar a tu cuenta."
      />
      <Card className="max-w-[860px] gap-4 p-5 text-[15px]">
        <div className="flex flex-wrap items-start gap-4">
          <span
            aria-hidden="true"
            className={cn(
              'flex size-13 shrink-0 items-center justify-center rounded-[14px]',
              active ? 'bg-baq-green-50 text-baq-green-800' : 'bg-baq-blue-50 text-baq-blue-500',
            )}
          >
            <ShieldCheck className="size-6.5" />
          </span>
          <div className="min-w-0 flex-[1_1_200px]">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
              <h2 className="font-brand text-xl font-semibold text-baq-blue-600">
                App de autenticación
              </h2>
              <Badge variant={active ? 'green' : 'gray'}>{active ? 'Activa' : 'Sin activar'}</Badge>
            </div>
            <p className="mt-1.5 max-w-[560px] leading-normal text-text-secondary">
              {active
                ? 'Te pedimos un código de tu app de autenticación cada vez que ingresas.'
                : 'Además de la contraseña, te pediremos un código de tu celular al ingresar. Así nadie entra a tu cuenta solo con la contraseña.'}
            </p>
          </div>
          {active ? null : (
            <Button
              variant="accent"
              size="lg"
              className="w-full sm:w-auto sm:self-center"
              onClick={() => setConfirming(true)}
            >
              Configurar
            </Button>
          )}
        </div>
        {active ? (
          <div className="border-t border-border-subtle pt-4">
            <h3 className="font-sans font-semibold">¿Cambiaste o perdiste el celular?</h3>
            <p className="mt-1 leading-normal text-text-secondary">
              Escribe a{' '}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold underline">
                {SUPPORT_EMAIL}
              </a>{' '}
              para que la desactiven. Luego la configuras aquí en el celular nuevo.
            </p>
          </div>
        ) : null}
      </Card>
      {confirming ? (
        <MfaPasswordDialog
          onClose={() => setConfirming(false)}
          onReady={startSetup}
          onError={handleError}
        />
      ) : null}
    </div>
  );
}
