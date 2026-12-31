import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { AuthScreen, type AuthScreenProps } from '@/components/auth/AuthScreen';
import { authLinkClass } from '@/components/auth/AuthLink';
import { Button } from '@/components/ui/button';
import { setupDataFrom } from '../mfa.rules';
import { MfaSteps } from './MfaSteps';

/** Propiedades de {@link MfaKeyStep}. */
export interface MfaKeyStepProps extends Pick<AuthScreenProps, 'direction' | 'onBack'> {
  otpauthUrl: string;
  onAdded: () => void;
  onShowQr: () => void;
}

/** Para quien no puede escanear el QR: la cuenta y la clave para escribirlas en la app. */
export function MfaKeyStep({ otpauthUrl, onAdded, onShowQr, ...screen }: MfaKeyStepProps) {
  const { account, key } = setupDataFrom(otpauthUrl);

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(key.replaceAll(' ', ''));
      toast.success('Clave copiada');
    } catch {
      // El navegador puede negar el portapapeles; la clave sigue en pantalla.
      toast.error('No pudimos copiar la clave. Selecciónala y cópiala.');
    }
  }

  return (
    <AuthScreen
      {...screen}
      icon={<MfaSteps current={1} />}
      title="Agrégala a mano"
      description="En tu app, elige ingresar una clave de configuración y escribe estos datos."
    >
      <dl className="divide-y divide-white/20 rounded-[18px] border border-white/30 bg-white/13 text-left backdrop-blur-[14px]">
        <div className="px-4 py-3">
          <dt className="text-[13px] text-white/80 wide:text-[15px]">Cuenta</dt>
          <dd className="mt-0.5 text-[17px] font-semibold break-words wide:text-[19px]">
            {account}
          </dd>
        </div>
        <div className="px-4 py-3">
          <dt className="text-[13px] text-white/80 wide:text-[15px]">Clave</dt>
          <dd className="mt-0.5 text-[17px] font-semibold tracking-wide break-words select-all wide:text-[19px]">
            {key}
          </dd>
        </div>
      </dl>
      <Button type="button" variant="glass" size="xl" onClick={copyKey}>
        <Copy aria-hidden="true" />
        Copiar la clave
      </Button>
      <Button type="button" variant="brand" size="xl" onClick={onAdded}>
        Ya la agregué
      </Button>
      <button type="button" onClick={onShowQr} className={authLinkClass}>
        Mostrar el código QR
      </button>
    </AuthScreen>
  );
}
