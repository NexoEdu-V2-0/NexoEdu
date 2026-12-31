import { TenantStatus, type TenantDetail } from '@nexoedu/shared';
import { Power, PowerOff } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { SectionCard } from '@/components/ui/section-card';
import { toastApiError } from '@/lib/api/errors';
import { useChangeTenantStatus } from '../api';
import { DeactivateSchoolDialog } from './DeactivateSchoolDialog';

/**
 * Tarjeta "Estado del colegio" (HU-25F): desactivar con confirmación o volver a
 * activar. Mientras el colegio se prepara o falló no se muestra, porque la API
 * responde 409.
 */
export function SchoolStatusSection({ school }: { school: TenantDetail }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const changeStatus = useChangeTenantStatus(school.id);

  async function handleDeactivate() {
    try {
      await changeStatus.mutateAsync('deactivate');
      toast.success('Institución desactivada', {
        description: 'Se cerraron las sesiones de sus usuarios. Los datos se conservan.',
      });
    } catch (error) {
      toastApiError(error);
    } finally {
      setConfirmOpen(false);
    }
  }

  async function handleActivate() {
    try {
      await changeStatus.mutateAsync('activate');
      toast.success('Institución activada', {
        description: 'Sus usuarios ya pueden volver a iniciar sesión.',
      });
    } catch (error) {
      toastApiError(error);
    }
  }

  if (school.status !== TenantStatus.ACTIVE && school.status !== TenantStatus.INACTIVE) {
    return null;
  }

  return (
    <SectionCard title="Estado de la institución">
      {school.status === TenantStatus.INACTIVE ? (
        <>
          <Callout tone="warning" title="Esta institución está desactivada.">
            Sus administradores y estudiantes no pueden iniciar sesión. Los datos se conservan: al
            activarla, cada quien vuelve a entrar con su contraseña.
          </Callout>
          <div className="flex justify-end">
            <Button
              variant="accent"
              size="lg"
              className="w-full sm:w-auto"
              disabled={changeStatus.isPending}
              onClick={() => void handleActivate()}
            >
              <Power aria-hidden="true" />
              {changeStatus.isPending ? 'Activando…' : 'Activar institución'}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="leading-normal text-text-secondary">
            Si la desactivas, se cierran al instante las sesiones de sus administradores y
            estudiantes y nadie de la institución podrá entrar. Los datos no se borran y puedes
            activarla de nuevo cuando quieras.
          </p>
          <div className="flex justify-end">
            <Button
              variant="outline"
              size="lg"
              className="w-full border-danger-200 text-danger-700 hover:bg-danger-50 hover:text-danger-700 sm:w-auto"
              onClick={() => setConfirmOpen(true)}
            >
              <PowerOff aria-hidden="true" />
              Desactivar institución
            </Button>
          </div>
        </>
      )}
      <DeactivateSchoolDialog
        school={school}
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        pending={changeStatus.isPending}
        onConfirm={() => void handleDeactivate()}
      />
    </SectionCard>
  );
}
