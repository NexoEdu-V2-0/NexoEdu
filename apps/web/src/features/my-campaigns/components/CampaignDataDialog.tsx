import { zodResolver } from '@hookform/resolvers/zod';
import {
  type CampaignFieldToUpdate,
  type CatalogsResponse,
  type MyCampaignCard,
  type StudentDetail,
} from '@nexoedu/shared';
import { Check, X } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { DismissibleCallout } from '@/components/ui/dismissible-callout';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Skeleton } from '@/components/ui/skeleton';
import { SuccessCheck, SuccessConfirmation } from '@/components/ui/success-confirmation';
import { CAMPAIGN_ORIGIN_LABELS, toBogotaDay } from '@/features/campaigns/campaigns.rules';
import { RadioCards } from '@/features/campaigns/components/RadioCards';
import { useCatalogs } from '@/features/catalogs/api';
import { neighborhoodsByLocality } from '@/features/catalogs/catalogs.rules';
import { useMyStudent } from '@/features/students/api';
import { occupationPairs } from '@/features/students/occupation.rules';
import { fieldErrorsFrom } from '@/features/students/students.rules';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { useUpdateCampaignData } from '../api';
import {
  asksOnlyOccupation,
  campaignDataSchema,
  OCCUPATION_OPTIONS,
  toCampaignDataForm,
  toCampaignDataUpdate,
  type CampaignDataForm,
} from '../campaign-data.rules';

/** Propiedades del diálogo "Actualizar mis datos". */
export interface CampaignDataDialogProps {
  campaign: MyCampaignCard;
  /** Se abrió justo al inscribirse: se le confirma antes de pedirle los datos. */
  justEnrolled?: boolean;
  onClose: () => void;
}

/** Pide solo los datos de la campaña, ya llenos con lo que tenemos. */
export function CampaignDataDialog({ campaign, justEnrolled, onClose }: CampaignDataDialogProps) {
  const student = useMyStudent();
  // Cómo estaban los datos antes de guardar; con esto se sabe si de verdad cambiaron.
  const [before, setBefore] = useState<StudentDetail | null>(null);
  const firstName = student.data?.firstNames.split(' ')[0];
  const catalogs = useCatalogs();
  const failed = student.isError || catalogs.isError;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent showCloseButton={false} className="rounded-2xl text-[15px] sm:max-w-[520px]">
        {before && student.data ? (
          <SuccessConfirmation
            title={
              <DialogTitle
                className="text-2xl leading-tight font-semibold text-baq-blue-600"
                render={<span />}
              >
                ¡Listo, {firstName}!
              </DialogTitle>
            }
            // Si la API no devolvió una fecha nueva, no afirmamos nada sobre la vigencia.
            freshness={
              student.data.dataUpdatedAt !== before.dataUpdatedAt
                ? { before: before.freshness, after: student.data.freshness }
                : undefined
            }
            onClose={onClose}
          >
            Tus datos quedaron actualizados en <strong>{campaign.title}</strong>.
          </SuccessConfirmation>
        ) : (
          <>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <DialogTitle className="font-brand text-[22px] leading-tight font-semibold text-baq-blue-600">
                  Actualizar mis datos
                </DialogTitle>
                <DialogDescription className="mt-1.5 text-[15px] wrap-anywhere text-text-secondary">
                  {campaign.title} · {CAMPAIGN_ORIGIN_LABELS[campaign.origin]}
                </DialogDescription>
              </div>
              <DialogClose
                aria-label="Cerrar"
                render={<Button variant="ghost" size="icon-lg" className="-mt-1 -mr-2" />}
              >
                <X aria-hidden="true" />
              </DialogClose>
            </div>
            {student.data && catalogs.data ? (
              <>
                {justEnrolled ? (
                  <div role="status" className="flex items-center gap-3">
                    <SuccessCheck className="size-11" />
                    <p>
                      <strong>¡Listo, {firstName}! Quedaste inscrito.</strong>
                      <br />
                      Ahora confirma tus datos.
                    </p>
                  </div>
                ) : null}
                <CampaignDataFields
                  campaign={campaign}
                  student={student.data}
                  catalogs={catalogs.data}
                  onSaved={setBefore}
                  onClose={onClose}
                />
              </>
            ) : failed ? (
              <EmptyState
                title="No pudimos cargar tus datos"
                description="Revisa tu conexión e intenta de nuevo."
                action={
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => {
                      if (student.isError) void student.refetch();
                      if (catalogs.isError) void catalogs.refetch();
                    }}
                  >
                    Reintentar
                  </Button>
                }
              />
            ) : (
              <Skeleton className="h-48 w-full" aria-label="Cargando tus datos" />
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CampaignDataFields({
  campaign,
  student,
  catalogs,
  onSaved,
  onClose,
}: CampaignDataDialogProps & {
  student: StudentDetail;
  catalogs: CatalogsResponse;
  /** Recibe cómo estaba el estudiante antes de guardar. */
  onSaved: (before: StudentDetail) => void;
}) {
  const fields = campaign.fieldsToUpdate;
  const update = useUpdateCampaignData(campaign);
  const today = toBogotaDay(new Date());
  const schema = useMemo(() => campaignDataSchema(fields, today), [fields, today]);
  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<CampaignDataForm>({
    resolver: zodResolver(schema),
    defaultValues: toCampaignDataForm(student),
  });
  const [localityId, neighborhoodId, occupation] = useWatch({
    control,
    name: ['localityId', 'neighborhoodId', 'occupationStatus'],
  });

  const asks = (field: CampaignFieldToUpdate) => fields.includes(field);
  const change = { shouldDirty: true, shouldValidate: true };

  async function save(values: CampaignDataForm) {
    try {
      // Al terminar, el perfil ya se volvió a pedir (ver useUpdateCampaignData).
      await update.mutateAsync(toCampaignDataUpdate(values, fields));
      onSaved(student);
    } catch (error) {
      const details = error instanceof ApiError ? fieldErrorsFrom(error.details) : [];
      const known = details.filter(({ field }) => field in values);
      for (const { field, message } of known) {
        setError(field as keyof CampaignDataForm, { message });
      }
      if (known.length === 0) toastApiError(error);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit(save)} noValidate>
      <DismissibleCallout
        id={asksOnlyOccupation(fields) ? 'occupation-data' : 'campaign-data'}
        tone="info"
      >
        {asksOnlyOccupation(fields) ? (
          'Esta campaña pide tus datos de ocupación. Si no estudias ni trabajas, elige «Ninguna» y no hay más que llenar.'
        ) : (
          <>
            Te pedimos <strong>solo los datos de esta campaña</strong>, con lo que ya tenemos. Si
            están bien, confírmalos tal cual. Documento, fecha de nacimiento y institución no se
            cambian aquí.
          </>
        )}
      </DismissibleCallout>

      {asks('email') ? (
        <FormField
          label="Correo electrónico"
          required
          htmlFor="data-email"
          error={errors.email?.message}
        >
          <Input
            id="data-email"
            type="email"
            autoComplete="email"
            aria-required="true"
            aria-invalid={!!errors.email}
            {...register('email')}
          />
        </FormField>
      ) : null}
      {asks('phone') ? (
        <FormField label="Teléfono" optional htmlFor="data-phone" error={errors.phone?.message}>
          <Input
            id="data-phone"
            type="tel"
            autoComplete="tel"
            aria-invalid={!!errors.phone}
            {...register('phone')}
          />
        </FormField>
      ) : null}
      {asks('address') ? (
        <FormField
          label="Dirección"
          optional
          htmlFor="data-address"
          error={errors.address?.message}
        >
          <Input
            id="data-address"
            autoComplete="street-address"
            aria-invalid={!!errors.address}
            {...register('address')}
          />
        </FormField>
      ) : null}
      {asks('localityId') ? (
        <FormField
          label="Localidad"
          required
          htmlFor="data-locality"
          error={errors.localityId?.message}
        >
          <Select
            value={localityId}
            onValueChange={(value) => {
              setValue('localityId', value ?? '', change);
              // El barrio anterior no pertenece a la localidad nueva.
              setValue('neighborhoodId', '');
            }}
          >
            <SelectTrigger id="data-locality" className="w-full" aria-invalid={!!errors.localityId}>
              <SelectValue>{nameOf(catalogs.localities, localityId)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {catalogs.localities.map((locality) => (
                <SelectItem key={locality.id} value={String(locality.id)}>
                  {locality.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      ) : null}
      {asks('neighborhoodId') ? (
        <FormField
          label="Barrio"
          required
          htmlFor="data-neighborhood"
          error={errors.neighborhoodId?.message}
        >
          <Select
            value={neighborhoodId}
            onValueChange={(value) => setValue('neighborhoodId', value ?? '', change)}
          >
            <SelectTrigger
              id="data-neighborhood"
              className="w-full"
              aria-invalid={!!errors.neighborhoodId}
            >
              <SelectValue>{nameOf(catalogs.neighborhoods, neighborhoodId)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {neighborhoodsByLocality(catalogs.neighborhoods, Number(localityId)).map(
                (neighborhood) => (
                  <SelectItem key={neighborhood.id} value={String(neighborhood.id)}>
                    {neighborhood.name}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </FormField>
      ) : null}
      {asks('occupationStatus') ? (
        <RadioCards
          name="occupationStatus"
          label="Situación ocupacional"
          required
          options={OCCUPATION_OPTIONS}
          value={occupation}
          onChange={(value) => setValue('occupationStatus', value, { shouldDirty: true })}
          error={errors.occupationStatus?.message}
        />
      ) : null}
      {occupationPairs(occupation).map(({ place, since, placeLabel, sinceLabel }) => (
        <Fragment key={place}>
          {asks(place) ? (
            <FormField
              label={placeLabel}
              required
              htmlFor={`data-${place}`}
              error={errors[place]?.message}
            >
              <Input
                id={`data-${place}`}
                autoComplete="organization"
                aria-required="true"
                aria-invalid={!!errors[place]}
                {...register(place)}
              />
            </FormField>
          ) : null}
          {asks(since) ? (
            <FormField
              label={sinceLabel}
              required
              htmlFor={`data-${since}`}
              error={errors[since]?.message}
            >
              <Input
                id={`data-${since}`}
                type="date"
                max={today}
                aria-required="true"
                aria-invalid={!!errors[since]}
                {...register(since)}
              />
            </FormField>
          ) : null}
        </Fragment>
      ))}

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="lg" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" variant="accent" size="lg" disabled={update.isPending}>
          <Check aria-hidden="true" />
          {update.isPending ? 'Guardando…' : 'Guardar y confirmar'}
        </Button>
      </div>
    </form>
  );
}

/** Nombre de la opción elegida, o la invitación a elegir una. */
function nameOf(items: { id: number; name: string }[], id: string): string {
  return items.find((item) => String(item.id) === id)?.name ?? 'Selecciona una opción';
}
