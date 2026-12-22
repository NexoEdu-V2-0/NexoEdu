import { zodResolver } from '@hookform/resolvers/zod';
import type { CurrentConsentPolicy } from '@nexoedu/shared';
import { CircleCheck } from 'lucide-react';
import {
  Controller,
  useForm,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { CheckboxField } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PlainTextViewer } from '@/components/ui/plain-text-viewer';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { useConsentStatus, useCurrentPolicy, useGiveConsent } from '@/features/consents/api';
import {
  EMPTY_CONSENT_FORM,
  studentFirstName,
  toConsentRequest,
  type ConsentFormValues,
} from '@/features/consents/consents.rules';
import { consentSchema } from '@/features/consents/consents.schema';
import { homePathForRole } from '@/layouts/navigation.rules';
import { ApiError, renewSession } from '@/lib/api/client';
import { useSession } from '@/lib/auth/session';
import { formatBogotaDate } from '@/lib/dates';

/**
 * Autorización de datos personales (`/consent`, HU-31F). El estudiante llega
 * aquí antes de usar NexoEdu si le falta aceptar la política vigente de su
 * colegio. Si es menor, la acepta su acudiente desde esta misma cuenta.
 */
export function ConsentPage() {
  const { user } = useSession();
  const policy = useCurrentPolicy();
  const status = useConsentStatus();

  // Va dentro de RequireRole(STUDENT): siempre hay usuario.
  if (!user) return null;
  // Ya aceptó (por ejemplo, volvió con el botón Atrás): no hay nada que hacer aquí.
  if (!user.mustConsent) return <Navigate to={homePathForRole(user.role)} replace />;

  const tenantName = user.tenantName ?? 'tu colegio';

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Autorización de datos personales"
        meta={
          <p>
            Antes de seguir, lee cómo {tenantName} usa tus datos personales y acepta la política.
          </p>
        }
      />
      <div className="flex w-full flex-col gap-5">
        {policy.isPending || status.isPending ? (
          <ConsentLoading />
        ) : policy.isError || status.isError ? (
          <EmptyState
            title="No pudimos cargar la política"
            description="Intenta de nuevo en un momento."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void policy.refetch();
                  void status.refetch();
                }}
              >
                Intentar de nuevo
              </Button>
            }
          />
        ) : (
          <ConsentForm
            policy={policy.data}
            requiresGuardianConsent={status.data.requiresGuardianConsent}
            firstName={studentFirstName(user.displayName)}
          />
        )}
      </div>
    </div>
  );
}

interface ConsentFormProps {
  policy: CurrentConsentPolicy;
  requiresGuardianConsent: boolean;
  firstName: string;
}

/** Vistas ConsMayor, ConsMenor y ConsMenorErrores. */
function ConsentForm({ policy, requiresGuardianConsent, firstName }: ConsentFormProps) {
  const { startSession } = useSession();
  const navigate = useNavigate();
  const giveConsent = useGiveConsent();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, submitCount },
  } = useForm<ConsentFormValues>({
    resolver: zodResolver(consentSchema(requiresGuardianConsent)),
    defaultValues: EMPTY_CONSENT_FORM,
  });

  async function onSubmit(values: ConsentFormValues) {
    try {
      await giveConsent.mutateAsync(toConsentRequest(values, requiresGuardianConsent));
      // El mustConsent que hay en memoria quedó viejo: traemos la sesión al día
      // para que RequireAuth deje pasar al perfil (guia-frontend.md §2.3).
      const renewed = await renewSession();
      if (renewed) startSession(renewed);
      navigate('/student/profile', { replace: true });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Intenta de nuevo en un momento.';
      setError('root', { message });
    }
  }

  const hasFieldErrors = submitCount > 0 && (!!errors.guardian || !!errors.accepted);

  return (
    <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)} noValidate>
      {requiresGuardianConsent ? (
        <Callout tone="warning">
          Como eres menor de edad, tu <strong>madre, padre o acudiente</strong> debe leer la
          política, escribir sus datos y aceptarla desde tu cuenta.
        </Callout>
      ) : null}

      {errors.root ? (
        <Callout tone="danger" title="No pudimos guardar la autorización.">
          {errors.root.message}
        </Callout>
      ) : hasFieldErrors ? (
        <Callout tone="danger" title="No pudimos guardar la autorización.">
          Revisa los campos marcados en rojo.
        </Callout>
      ) : null}

      <SectionCard title="Política de tratamiento de datos">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="blue">Versión {policy.version}</Badge>
          <span className="text-sm text-muted-foreground">
            Publicada el {formatBogotaDate(policy.publishedAt)}
          </span>
        </div>
        <PlainTextViewer text={policy.content} label="Texto de la política" />
      </SectionCard>

      {requiresGuardianConsent ? (
        <GuardianFields
          firstName={firstName}
          register={register}
          control={control}
          errors={errors}
        />
      ) : null}

      <SectionCard>
        <CheckboxField
          label={
            requiresGuardianConsent
              ? `Soy el acudiente de ${firstName}, leí la política y autorizo el tratamiento de sus datos`
              : 'Leí la política y autorizo el tratamiento de mis datos personales'
          }
          hint="Guardamos la versión que aceptas y la fecha."
          error={errors.accepted?.message}
          {...register('accepted')}
        />
        <div className="flex justify-end">
          <Button
            type="submit"
            variant="accent"
            size="lg"
            className="w-full sm:w-auto"
            disabled={isSubmitting}
          >
            <CircleCheck aria-hidden="true" />
            {isSubmitting ? 'Guardando…' : 'Aceptar y continuar'}
          </Button>
        </div>
      </SectionCard>
    </form>
  );
}

interface GuardianFieldsProps {
  firstName: string;
  register: UseFormRegister<ConsentFormValues>;
  control: Control<ConsentFormValues>;
  errors: FieldErrors<ConsentFormValues>;
}

/** Datos del acudiente: solo para un menor, y nunca precargados. */
function GuardianFields({ firstName, register, control, errors }: GuardianFieldsProps) {
  const catalogs = useCatalogs();
  const guardianErrors = errors.guardian;

  return (
    <SectionCard
      title="Datos del acudiente"
      description={`Quien autoriza el tratamiento de los datos de ${firstName}.`}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Nombre completo"
          htmlFor="guardian-name"
          required
          error={guardianErrors?.fullName?.message}
        >
          <Input
            id="guardian-name"
            autoComplete="off"
            aria-invalid={!!guardianErrors?.fullName}
            {...register('guardian.fullName')}
          />
        </FormField>
        <FormField
          label="Tipo de documento"
          htmlFor="guardian-doc-type"
          required
          error={guardianErrors?.documentTypeCode?.message}
        >
          <Controller
            control={control}
            name="guardian.documentTypeCode"
            render={({ field }) => (
              <Select
                value={field.value ?? ''}
                onValueChange={(value) => field.onChange(value ?? '')}
                disabled={catalogs.isPending}
              >
                <SelectTrigger
                  id="guardian-doc-type"
                  className="w-full"
                  aria-invalid={!!guardianErrors?.documentTypeCode}
                >
                  <SelectValue>
                    {field.value
                      ? (catalogs.data?.documentTypes.find((t) => t.code === field.value)?.name ??
                        'Elige un tipo')
                      : 'Elige un tipo'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {catalogs.data?.documentTypes.map((type) => (
                    <SelectItem key={type.code} value={type.code}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormField>
        <FormField
          label="Número de documento"
          htmlFor="guardian-doc-number"
          required
          hint="Solo números y letras, sin puntos ni espacios."
          error={guardianErrors?.documentNumber?.message}
        >
          <Input
            id="guardian-doc-number"
            autoComplete="off"
            aria-invalid={!!guardianErrors?.documentNumber}
            {...register('guardian.documentNumber')}
          />
        </FormField>
        <FormField
          label="Parentesco"
          htmlFor="guardian-relationship"
          required
          hint="Por ejemplo: madre, padre, abuela, tío."
          error={guardianErrors?.relationship?.message}
        >
          <Input
            id="guardian-relationship"
            autoComplete="off"
            aria-invalid={!!guardianErrors?.relationship}
            {...register('guardian.relationship')}
          />
        </FormField>
      </div>
    </SectionCard>
  );
}

/** Mientras llegan la política y el estado del estudiante. */
function ConsentLoading() {
  return (
    <div className="flex flex-col gap-5" aria-label="Cargando la política">
      <Skeleton className="h-80 w-full rounded-2xl" />
      <Skeleton className="h-32 w-full rounded-2xl" />
    </div>
  );
}
