import { zodResolver } from '@hookform/resolvers/zod';
import {
  CONSENT_POLICY_MAX_LENGTH,
  type CurrentConsentPolicy,
  type UpdateConsentPolicyRequest,
} from '@nexoedu/shared';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { PlainTextViewer } from '@/components/ui/plain-text-viewer';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { CharacterCount, Textarea } from '@/components/ui/textarea';
import { useCurrentPolicy, usePublishPolicy } from '@/features/consents/api';
import { PublishPolicyDialog } from '@/features/consents/components/PublishPolicyDialog';
import { policySchema } from '@/features/consents/consents.schema';
import { HideInSupport } from '@/features/support/components/HideInSupport';
import { toastApiError } from '@/lib/api/errors';
import { formatBogotaDate } from '@/lib/dates';
import { useSession } from '@/lib/auth/session';

/**
 * Política de datos del colegio (`/admin/consent-policy`, HU-31F). Cada colegio
 * es responsable de los datos de sus estudiantes (Ley 1581), así que su admin
 * publica aquí su propia política; mientras no lo haga, rige el texto base.
 */
export function ConsentPolicyPage() {
  const policy = useCurrentPolicy();

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Política de datos"
        meta={
          <p>
            Cada institución publica su propia política. Tus estudiantes la aceptan antes de usar
            NexoEdu.
          </p>
        }
      />
      <div className="flex w-full flex-col gap-5">
        {policy.isPending ? (
          <div className="flex flex-col gap-5" aria-label="Cargando la política">
            <Skeleton className="h-72 w-full rounded-2xl" />
            <Skeleton className="h-96 w-full rounded-2xl" />
          </div>
        ) : policy.isError ? (
          <EmptyState
            title="No pudimos cargar la política"
            description="Intenta de nuevo en un momento."
            action={
              <Button variant="outline" onClick={() => void policy.refetch()}>
                Intentar de nuevo
              </Button>
            }
          />
        ) : (
          <>
            <CurrentPolicyCard policy={policy.data} />
            {/* key: al publicar, el formulario arranca otra vez desde el texto nuevo. */}
            <HideInSupport>
              <PublishPolicyForm key={policy.data.version} current={policy.data.content} />
            </HideInSupport>
          </>
        )}
      </div>
    </div>
  );
}

/** Versión vigente: la que ven los estudiantes. */
function CurrentPolicyCard({ policy }: { policy: CurrentConsentPolicy }) {
  return (
    <SectionCard
      title="Versión vigente"
      description={
        policy.isBaseText
          ? 'Es la que ven tus estudiantes. El texto base lo puso NexoEdu mientras la institución publica la suya.'
          : 'Es la que ven tus estudiantes.'
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {policy.isBaseText ? <Badge variant="yellow">Texto base sin revisar</Badge> : null}
        <span className="text-sm text-muted-foreground">
          Versión {policy.version} · publicada el {formatBogotaDate(policy.publishedAt)}
        </span>
      </div>
      <PlainTextViewer
        text={policy.content}
        label="Texto de la política vigente"
        className="max-h-55"
      />
    </SectionCard>
  );
}

/** Formulario para publicar una versión nueva, con confirmación (vistas PolVigente y PolConfirma). */
function PublishPolicyForm({ current }: { current: string }) {
  const { user } = useSession();
  const publish = usePublishPolicy();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<UpdateConsentPolicyRequest>({
    resolver: zodResolver(policySchema),
    defaultValues: { content: current },
  });
  const content = useWatch({ control, name: 'content' }) ?? '';

  async function onConfirm(values: UpdateConsentPolicyRequest) {
    try {
      await publish.mutateAsync(values);
      setConfirmOpen(false);
      toast.success('Publicaste la nueva versión. Tus estudiantes tendrán que aceptarla.');
    } catch (error) {
      setConfirmOpen(false);
      toastApiError(error);
    }
  }

  return (
    <SectionCard
      title="Publicar una versión nueva"
      description="Parte del texto vigente; edítalo y publícalo cuando la institución lo apruebe."
    >
      {/* El botón abre la confirmación solo si el texto pasa la validación. */}
      <form
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(() => setConfirmOpen(true))}
        noValidate
      >
        <FormField
          label="Texto de la política"
          htmlFor="policy-content"
          required
          error={errors.content?.message}
        >
          <Textarea
            id="policy-content"
            rows={12}
            aria-invalid={!!errors.content}
            aria-describedby="policy-content-help"
            {...register('content')}
          />
          <div
            id="policy-content-help"
            className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[13px] text-muted-foreground"
          >
            <span>Texto plano: se respetan los saltos de línea, sin negritas ni enlaces.</span>
            <CharacterCount count={content.length} max={CONSENT_POLICY_MAX_LENGTH} />
          </div>
        </FormField>

        <Callout tone="warning">
          <strong>
            Al publicar, todos tus estudiantes tendrán que aceptar la política otra vez
          </strong>{' '}
          antes de seguir usando NexoEdu. Las versiones anteriores se guardan; no se borran.
        </Callout>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={!isDirty}
            onClick={() => reset()}
          >
            Descartar cambios
          </Button>
          {/* Sin cambios no se publica: sería la misma política y obligaría a todos a aceptar de nuevo. */}
          <Button type="submit" variant="accent" size="lg" disabled={!isDirty}>
            <Send aria-hidden="true" />
            Publicar nueva versión
          </Button>
        </div>
      </form>

      <PublishPolicyDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        tenantName={user?.tenantName ?? 'tu institución'}
        pending={publish.isPending}
        onConfirm={() => void handleSubmit(onConfirm)()}
      />
    </SectionCard>
  );
}
