import type { TenantAdmin } from '@nexoedu/shared';
import { Send, UserCheck, UserPlus, UserX } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/section-card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toastApiError } from '@/lib/api/errors';
import { useResendAdminInvitation, useUpdateTenantAdminStatus } from '../api';
import { tenantAdminActions } from '../tenants.rules';
import { AddAdminDialog } from './AddAdminDialog';
import { AdminStatusBadge } from './AdminStatusBadge';
import { DeactivateAdminDialog } from './DeactivateAdminDialog';

// Medidas de la tabla del diseño: celdas de 12 × 14 px y texto de 15 px.
const HEAD = 'h-auto px-3.5 py-3 text-[15px] font-semibold';
const CELL = 'px-3.5 py-3 text-[15px]';

/** Propiedades de {@link SchoolAdminsSection}. */
export interface SchoolAdminsSectionProps {
  tenantId: string;
  tenantName: string;
  admins: TenantAdmin[];
  /**
   * El colegio está `ACTIVE`. Si no, la API no deja agregar admins ni
   * reenviar invitaciones (409), así que esas acciones no se muestran.
   */
  tenantActive: boolean;
}

/**
 * Sección "Administradores" del detalle de un colegio (HU-24F, vista
 * ColAdmins): tabla en escritorio y tarjetas en el celular, alta en un
 * diálogo, reenviar invitación y activar o desactivar con confirmación.
 */
export function SchoolAdminsSection({
  tenantId,
  tenantName,
  admins,
  tenantActive,
}: SchoolAdminsSectionProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [toDeactivate, setToDeactivate] = useState<TenantAdmin | null>(null);
  const updateStatus = useUpdateTenantAdminStatus(tenantId);
  const resend = useResendAdminInvitation(tenantId);

  async function handleResend(admin: TenantAdmin) {
    try {
      await resend.mutateAsync(admin.id);
      toast.success('Invitación reenviada', {
        description: `Enviamos un enlace nuevo a ${admin.email}. El anterior ya no sirve.`,
      });
    } catch (error) {
      toastApiError(error);
    }
  }

  async function handleActivate(admin: TenantAdmin) {
    try {
      const updated = await updateStatus.mutateAsync({ userId: admin.id, status: 'ACTIVE' });
      // Si nunca activó su cuenta, vuelve a quedar pendiente: necesita una invitación nueva.
      toast.success('Administrador activado', {
        description:
          updated.status === 'PENDING_ACTIVATION'
            ? `${admin.email} todavía no ha activado su cuenta. Reenvíale la invitación.`
            : `${admin.email} puede volver a entrar.`,
      });
    } catch (error) {
      toastApiError(error);
    }
  }

  async function handleDeactivate() {
    if (!toDeactivate) return;
    try {
      await updateStatus.mutateAsync({ userId: toDeactivate.id, status: 'DISABLED' });
      toast.success('Administrador desactivado', {
        description: `${toDeactivate.email} ya no puede entrar a NexoEdu.`,
      });
    } catch (error) {
      toastApiError(error);
    } finally {
      setToDeactivate(null);
    }
  }

  function actionsFor(admin: TenantAdmin) {
    const actions = tenantAdminActions(admin.status).filter(
      (action) => tenantActive || action !== 'resend',
    );
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {actions.map((action) => {
          if (action === 'resend') {
            return (
              <Button
                key={action}
                variant="text-accent"
                size="inline"
                disabled={resend.isPending}
                onClick={() => void handleResend(admin)}
              >
                <Send aria-hidden="true" />
                Reenviar invitación
              </Button>
            );
          }
          if (action === 'deactivate') {
            return (
              <Button
                key={action}
                variant="text-danger"
                size="inline"
                onClick={() => setToDeactivate(admin)}
              >
                <UserX aria-hidden="true" />
                Desactivar
              </Button>
            );
          }
          return (
            <Button
              key={action}
              variant="text"
              size="inline"
              disabled={updateStatus.isPending}
              onClick={() => void handleActivate(admin)}
            >
              <UserCheck aria-hidden="true" />
              Activar
            </Button>
          );
        })}
      </div>
    );
  }

  return (
    <SectionCard
      title="Administradores"
      description="Una institución puede tener varios. Cada uno entra con una cuenta nueva."
      action={
        tenantActive ? (
          <Button size="lg" className="w-full sm:w-auto" onClick={() => setAddOpen(true)}>
            <UserPlus aria-hidden="true" />
            Agregar administrador
          </Button>
        ) : null
      }
    >
      {admins.length === 0 ? (
        <p className="text-text-secondary">Esta institución aún no tiene administradores.</p>
      ) : (
        <>
          {/* Escritorio: tabla. */}
          <div className="hidden overflow-hidden rounded-xl border border-border md:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-bg-subtle hover:bg-bg-subtle">
                  <TableHead className={HEAD}>Correo</TableHead>
                  <TableHead className={HEAD}>Estado</TableHead>
                  <TableHead className={HEAD}>Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {admins.map((admin) => (
                  <TableRow key={admin.id}>
                    <TableCell className={`${CELL} font-semibold wrap-anywhere whitespace-normal`}>
                      {admin.email}
                    </TableCell>
                    <TableCell className={CELL}>
                      <AdminStatusBadge status={admin.status} />
                    </TableCell>
                    <TableCell className={CELL}>{actionsFor(admin)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Celular: una tarjeta por admin. */}
          <ul aria-label="Administradores" className="flex flex-col gap-2.5 md:hidden">
            {admins.map((admin) => (
              <li
                key={admin.id}
                className="flex flex-col gap-2.5 rounded-xl border border-border px-3.5 py-3"
              >
                <span className="font-semibold wrap-anywhere">{admin.email}</span>
                <AdminStatusBadge status={admin.status} />
                {actionsFor(admin)}
              </li>
            ))}
          </ul>
        </>
      )}

      <AddAdminDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        tenantId={tenantId}
        tenantName={tenantName}
      />
      <DeactivateAdminDialog
        email={toDeactivate?.email ?? null}
        onCancel={() => setToDeactivate(null)}
        pending={updateStatus.isPending}
        onConfirm={() => void handleDeactivate()}
      />
    </SectionCard>
  );
}
