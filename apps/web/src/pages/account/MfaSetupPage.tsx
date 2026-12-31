import { ErrorCode } from '@nexoedu/shared';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { authLinkClass } from '@/components/auth/AuthLink';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { Button, buttonVariants } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { StatusIcon } from '@/components/ui/status-icon';
import { useSetupMfa, useVerifyMfa } from '@/features/auth/api';
import { authErrorMessage } from '@/features/auth/auth-errors';
import { MfaCodeForm } from '@/features/auth/components/MfaCodeForm';
import { MfaKeyStep } from '@/features/auth/components/MfaKeyStep';
import { MfaSteps } from '@/features/auth/components/MfaSteps';
import { QrCode } from '@/features/auth/components/QrCode';
import { ApiError, renewSession } from '@/lib/api/client';
import { playLoginSweep } from '@/lib/auth/login-sweep';
import { getPendingMfaSetup, setPendingMfaSetup } from '@/lib/auth/mfa-memory';
import { MFA_ACCOUNT_PATH, pathAfterLogin } from '@/lib/auth/redirect.rules';
import { useSession } from '@/lib/auth/session';
import { useMediaQuery } from '@/lib/use-media-query';

type Step = 'offer' | 'app' | 'qr' | 'key' | 'code' | 'done';

/**
 * Recorrido para activar la verificación en dos pasos (`/account/mfa/setup`, HU-17F),
 * un paso por pantalla. Se llega después del login, donde se ofrece y se puede dejar
 * para luego, o desde "Verificación en dos pasos" en la cuenta.
 */
export function MfaSetupPage() {
  const [pending] = useState(getPendingMfaSetup);
  // En el celular la app de autenticación está en el mismo equipo y no hay cómo escanear
  // la propia pantalla: ahí se abre la app; en el computador va el QR.
  const firstAddStep: Step = useMediaQuery('(min-width: 64rem)') ? 'qr' : 'app';
  // Ya quedó en el estado de esta pantalla: que no siga guardado al salir de ella.
  useEffect(() => setPendingMfaSetup(null), []);

  const { user, startSession } = useSession();
  const setupMfa = useSetupMfa();
  const verifyMfa = useVerifyMfa();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [otpauthUrl, setOtpauthUrl] = useState(
    pending?.from === 'account' ? pending.otpauthUrl : '',
  );
  const [view, setView] = useState<{ step: Step; direction: 'forward' | 'back' }>(() => ({
    step: pending?.from === 'account' ? firstAddStep : 'offer',
    direction: 'forward',
  }));

  // Al recargar se pierde la contraseña: se empieza de nuevo desde la cuenta.
  if (!pending || !user) return <Navigate to={MFA_ACCOUNT_PATH} replace />;

  const exitPath =
    pending.from === 'account'
      ? MFA_ACCOUNT_PATH
      : pathAfterLogin(searchParams.get('redirectTo'), user.role);
  async function exit() {
    // Si venía del login, aquí es donde por fin entra a la app.
    if (pending?.from === 'login') await playLoginSweep();
    navigate(exitPath, { replace: true });
  }
  const goTo = (step: Step) => setView({ step, direction: 'forward' });
  const goBackTo = (step: Step) => setView({ step, direction: 'back' });

  /** La sesión todavía dice que no está activa; el refresh la trae al día. */
  async function refreshSession() {
    const renewed = await renewSession();
    if (renewed) startSession(renewed);
  }

  /** Se activó desde otra pestaña: no hay nada más que configurar aquí. */
  async function leaveIfAlreadyEnabled(error: unknown): Promise<boolean> {
    if (!(error instanceof ApiError) || error.code !== ErrorCode.MFA_ALREADY_ENABLED) return false;
    toast.success(error.message);
    await refreshSession();
    exit();
    return true;
  }

  async function start() {
    // Si volvió atrás, sigue con el mismo secreto: pedir otro dejaría sin efecto el
    // que quizá ya guardó en su app.
    if (otpauthUrl) return goTo(firstAddStep);
    if (pending?.from !== 'login') return;
    try {
      const response = await setupMfa.mutateAsync({ currentPassword: pending.currentPassword });
      setOtpauthUrl(response.otpauthUrl);
      goTo(firstAddStep);
    } catch (error) {
      // El mensaje sale de `setupMfa.error`.
      await leaveIfAlreadyEnabled(error);
    }
  }

  async function activate(code: string) {
    try {
      await verifyMfa.mutateAsync({ code });
    } catch (error) {
      if (await leaveIfAlreadyEnabled(error)) return;
      throw error;
    }
    goTo('done');
    await refreshSession();
  }

  const { step, direction } = view;
  const backFromAdd = pending.from === 'login' ? () => goBackTo('offer') : exit;
  // La llave vuelve a montar la pantalla en cada paso, para repetir la entrada.
  const screen = { key: step, direction };

  switch (step) {
    case 'offer':
      return (
        <AuthScreen
          {...screen}
          key={step}
          icon={<StatusIcon tone="secure" />}
          title="Protege tu cuenta"
          description="Desde tu cuenta se ven los datos de todas las instituciones. Además de la contraseña, te pediremos un código de tu celular al ingresar."
        >
          {setupMfa.error ? (
            <Callout tone="danger" glass className="auth-shake">
              {authErrorMessage(setupMfa.error)}
            </Callout>
          ) : (
            <Callout tone="info" glass>
              Necesitas una app de autenticación, como Google Authenticator o Microsoft
              Authenticator.
            </Callout>
          )}
          <Button
            type="button"
            variant="brand"
            size="xl"
            disabled={setupMfa.isPending}
            onClick={start}
          >
            {setupMfa.isPending ? 'Preparando…' : 'Configurar ahora'}
          </Button>
          <button type="button" onClick={exit} className={authLinkClass}>
            Ahora no
          </button>
        </AuthScreen>
      );
    case 'app':
      return (
        <AuthScreen
          {...screen}
          key={step}
          icon={
            <>
              <MfaSteps current={1} />
              <StatusIcon tone="phone" />
            </>
          }
          title="Agrega NexoEdu a tu app"
          description="Se abrirá tu app de autenticación con la cuenta lista. Guárdala allí y vuelve a esta pantalla."
          onBack={backFromAdd}
        >
          <a href={otpauthUrl} className={buttonVariants({ variant: 'brand', size: 'xl' })}>
            Abrir mi app
          </a>
          <Button type="button" variant="glass" size="xl" onClick={() => goTo('code')}>
            Ya la agregué
          </Button>
          <button type="button" onClick={() => goTo('key')} className={authLinkClass}>
            No se abre o uso otro celular
          </button>
        </AuthScreen>
      );
    case 'qr':
      return (
        <AuthScreen
          {...screen}
          key={step}
          icon={<MfaSteps current={1} />}
          title="Escanea este código"
          description="En tu app de autenticación, elige agregar una cuenta y apunta la cámara aquí."
          onBack={firstAddStep === 'qr' ? backFromAdd : () => goBackTo('app')}
        >
          <QrCode
            value={otpauthUrl}
            label="Código QR para la app de autenticación"
            className="size-58 self-center rounded-3xl shadow-[0_18px_44px_rgb(0_0_0/0.32)] shorter:size-48 wide:size-64"
          />
          <Button type="button" variant="brand" size="xl" onClick={() => goTo('code')}>
            Ya lo escaneé
          </Button>
          <button type="button" onClick={() => goTo('key')} className={authLinkClass}>
            No puedo escanearlo
          </button>
        </AuthScreen>
      );
    case 'key':
      return (
        <MfaKeyStep
          {...screen}
          key={step}
          otpauthUrl={otpauthUrl}
          onAdded={() => goTo('code')}
          onShowQr={() => goTo('qr')}
          onBack={() => goBackTo(firstAddStep)}
        />
      );
    case 'code':
      return (
        <AuthScreen
          {...screen}
          key={step}
          icon={<MfaSteps current={2} />}
          title="Escribe el código"
          description="Tu app muestra 6 dígitos para NexoEdu. Cambian cada 30 segundos."
          onBack={() => goBackTo(firstAddStep)}
        >
          <MfaCodeForm submitLabel="Activar" onCode={activate} />
          <button type="button" onClick={() => goBackTo(firstAddStep)} className={authLinkClass}>
            Volver al paso anterior
          </button>
        </AuthScreen>
      );
    case 'done':
      return (
        <AuthScreen
          {...screen}
          key={step}
          icon={<StatusIcon tone="success" />}
          title="Tu cuenta quedó protegida"
          description="Desde el próximo ingreso te pediremos el código. No borres NexoEdu de tu app de autenticación."
        >
          <Button type="button" variant="brand" size="xl" onClick={exit}>
            {pending.from === 'account' ? 'Volver a mi cuenta' : 'Entrar a NexoEdu'}
          </Button>
        </AuthScreen>
      );
  }
}
