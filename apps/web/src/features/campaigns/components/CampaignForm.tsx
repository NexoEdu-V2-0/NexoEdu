import { zodResolver } from '@hookform/resolvers/zod';
import {
  CampaignCategory,
  CampaignOrigin,
  CampaignStatus,
  type CampaignDetail,
  type CatalogsResponse,
} from '@nexoedu/shared';
import { Check } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Controller, FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { CampaignCard } from '@/components/ui/campaign-card';
import { CheckboxField } from '@/components/ui/checkbox';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SectionCard } from '@/components/ui/section-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CharacterCount, Textarea } from '@/components/ui/textarea';
import { fieldErrorsFrom, formatDate } from '@/features/students/students.rules';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import {
  useCreateCampaign,
  useSaveCampaignDocument,
  useUpdateCampaign,
  useUploadCampaignImage,
} from '../api';
import {
  buildCampaignPatches,
  campaignFormSchema,
  DESCRIPTION_MAX,
  EMAIL_MESSAGE_MAX,
  EMPTY_CAMPAIGN_FORM,
  formFieldFromApi,
  hasStarted,
  TITLE_MAX,
  toCampaignForm,
  toCampaignInput,
  type CampaignFormValues,
} from '../campaign-form.rules';
import {
  CAMPAIGN_CATEGORY_LABELS,
  campaignsPath,
  FIELD_GROUPS,
  toggleFieldGroup,
} from '../campaigns.rules';
import { documentChanged } from '../document.rules';
import { CampaignCategoryBadge, CampaignOriginBadge } from './CampaignBadges';
import { CampaignImageSection } from './CampaignImageSection';
import { CriteriaSection } from './CriteriaSection';
import { DocumentSection } from './DocumentSection';
import { ScopeSection } from './ScopeSection';
import { StagesSection } from './StagesSection';

/** Propiedades del formulario de campaña. */
export interface CampaignFormProps {
  origin: CampaignOrigin;
  catalogs: CatalogsResponse;
  /** Campaña que se edita; sin ella es un alta. */
  campaign?: CampaignDetail;
}

/**
 * Formulario de campaña (alta y edición) con la vista previa de la tarjeta.
 * En Graduados solo salen los textos, que es lo único que la API deja editar.
 */
export function CampaignForm({ origin, catalogs, campaign }: CampaignFormProps) {
  const navigate = useNavigate();
  const create = useCreateCampaign(origin);
  const update = useUpdateCampaign(origin, campaign?.id ?? '');
  const uploadImage = useUploadCampaignImage(origin);
  const saveDocument = useSaveCampaignDocument();
  // El archivo elegido y una URL temporal para verlo sin subirlo.
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const previewUrl = image?.url ?? campaign?.imageUrl ?? null;

  // Suelta la URL temporal al cambiar de imagen o salir; si no, el archivo se queda en memoria.
  useEffect(() => {
    if (!image) return;
    return () => URL.revokeObjectURL(image.url);
  }, [image]);

  // La fecha de "hoy" se fija al abrir; la API vuelve a validarla al guardar.
  const schema = useMemo(() => campaignFormSchema(campaign, new Date()), [campaign]);
  const form = useForm<CampaignFormValues>({
    resolver: zodResolver(schema),
    defaultValues: campaign ? toCampaignForm(campaign) : EMPTY_CAMPAIGN_FORM,
  });
  const { errors, isSubmitting } = form.formState;

  const isSystem = campaign?.isSystemCampaign ?? false;
  const isDistrict = origin === CampaignOrigin.DISTRICT;
  const locked = hasStarted(campaign, new Date());
  // Una campaña publicada no vuelve a borrador desde aquí: dejaría de verse sin avisar.
  const canBeDraft = !campaign || campaign.status === CampaignStatus.DRAFT;

  async function save(values: CampaignFormValues, publish: boolean) {
    let id = campaign?.id;
    try {
      if (campaign) {
        const patches = buildCampaignPatches(campaign, values, publish, new Date());
        if (patches.length > 0) await update.mutateAsync(patches);
      } else {
        const status = publish ? CampaignStatus.ACTIVE : CampaignStatus.DRAFT;
        id = (await create.mutateAsync(toCampaignInput(values, origin, status, new Date()))).id;
      }
    } catch (error) {
      showErrors(error);
      return;
    }
    try {
      if (id && documentChanged(campaign?.document ?? null, values.document)) {
        await saveDocument.mutateAsync({ id, document: values.document });
      }
      if (image && id) await uploadImage.mutateAsync({ id, file: image.file });
      toast.success(
        publish ? 'Campaña publicada' : campaign ? 'Cambios guardados' : 'Borrador guardado',
      );
      // Reemplaza el formulario en el historial: con "atrás" no se vuelve a abrir.
      navigate(`${campaignsPath(origin)}/${id}`, { replace: true });
    } catch (error) {
      // La campaña ya quedó guardada: seguimos en su edición para no crearla dos veces.
      toastApiError(error);
      toast.warning(
        'La campaña se guardó, pero faltó la imagen o el documento. Revísalos e intenta otra vez.',
      );
      navigate(`${campaignsPath(origin)}/${id}/edit`, { replace: true });
    }
  }

  /** Pone cada error de la API junto a su campo; lo que no tenga campo sale en un toast. */
  function showErrors(error: unknown) {
    let shown = false;
    if (error instanceof ApiError) {
      for (const { field, message } of fieldErrorsFrom(error.details)) {
        const name = formFieldFromApi(field);
        if (!name) continue;
        form.setError(name, { message });
        shown = true;
      }
    }
    if (!shown) toastApiError(error);
  }

  const submitAs = (publish: boolean) => form.handleSubmit((values) => save(values, publish));

  return (
    <FormProvider {...form}>
      <form
        className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]"
        onSubmit={submitAs(canBeDraft)}
        noValidate
      >
        <div className="flex min-w-0 flex-col gap-5">
          {Object.keys(errors).length > 0 ? (
            <Callout tone="danger" title="No se pudo guardar.">
              Revisa los campos marcados en rojo.
            </Callout>
          ) : null}

          <InfoSection withCategory={!isSystem} />
          {isSystem ? null : (
            <>
              <CampaignImageSection
                file={image?.file ?? null}
                previewUrl={previewUrl}
                onChange={(file) =>
                  setImage(file ? { file, url: URL.createObjectURL(file) } : null)
                }
              />
              <DatesSection locked={locked} />
              {isDistrict ? (
                <ScopeSection localities={catalogs.localities} locked={locked} />
              ) : null}
              <CriteriaSection
                title={isDistrict ? '¿Quién la ve?' : 'Alcance de la Campaña'}
                catalogs={catalogs}
                locked={locked}
              />
              <FieldsSection />
              <StagesSection campaign={campaign} locked={locked && !canBeDraft} />
              {isDistrict ? null : <DocumentSection stored={Boolean(campaign?.document)} />}
            </>
          )}
          <EmailSection />

          <div className="flex flex-wrap justify-end gap-2">
            <Link
              to={campaign ? `${campaignsPath(origin)}/${campaign.id}` : campaignsPath(origin)}
              className={buttonVariants({ variant: 'outline', size: 'lg' })}
            >
              Cancelar
            </Link>
            {canBeDraft ? (
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={isSubmitting}
                onClick={submitAs(false)}
              >
                Guardar borrador
              </Button>
            ) : null}
            <Button type="submit" variant="accent" size="lg" disabled={isSubmitting}>
              <Check aria-hidden="true" />
              {isSubmitting ? 'Guardando…' : canBeDraft ? 'Publicar campaña' : 'Guardar cambios'}
            </Button>
          </div>
        </div>

        <CampaignPreview origin={origin} imageUrl={previewUrl} />
      </form>
    </FormProvider>
  );
}

function InfoSection({ withCategory }: { withCategory: boolean }) {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<CampaignFormValues>();
  const description = useWatch({ control, name: 'description' });
  return (
    <SectionCard title="Información">
      <FormField
        label="Título"
        required
        htmlFor="title"
        hint={`Máximo ${TITLE_MAX} caracteres.`}
        error={errors.title?.message}
      >
        <Input
          id="title"
          autoComplete="off"
          aria-required="true"
          aria-invalid={!!errors.title}
          {...register('title')}
        />
      </FormField>
      <div className="flex flex-col gap-1.5">
        <FormField
          label="Descripción"
          required
          htmlFor="description"
          error={errors.description?.message}
        >
          <Textarea
            id="description"
            rows={4}
            aria-required="true"
            aria-invalid={!!errors.description}
            {...register('description')}
          />
        </FormField>
        <div className="flex flex-wrap justify-between gap-x-3 text-[13px] text-text-muted">
          <span>Texto plano: sin negritas ni enlaces.</span>
          <CharacterCount count={description.length} max={DESCRIPTION_MAX} />
        </div>
      </div>
      {/* En Graduados el tipo no se puede cambiar. */}
      {withCategory ? (
        <FormField label="Tipo de campaña" htmlFor="category">
          <Controller
            control={control}
            name="category"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="category" className="w-full sm:w-72">
                  <SelectValue>{CAMPAIGN_CATEGORY_LABELS[field.value]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.values(CampaignCategory).map((category) => (
                    <SelectItem key={category} value={category}>
                      {CAMPAIGN_CATEGORY_LABELS[category]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormField>
      ) : null}
    </SectionCard>
  );
}

function DatesSection({ locked }: { locked: boolean }) {
  const {
    register,
    formState: { errors },
  } = useFormContext<CampaignFormValues>();
  return (
    <SectionCard title="Fechas">
      <div className="grid items-start gap-4 *:min-w-0 sm:grid-cols-2">
        <FormField
          label="Fecha de inicio"
          required
          htmlFor="startsOn"
          hint={locked ? 'Ya empezó: no se cambia.' : 'No puede quedar en el pasado.'}
          error={errors.startsOn?.message}
        >
          <Input
            id="startsOn"
            type="date"
            // readOnly y no disabled: así react-hook-form conserva el valor.
            readOnly={locked}
            aria-required="true"
            aria-invalid={!!errors.startsOn}
            className={locked ? 'bg-bg-subtle text-text-muted' : undefined}
            {...register('startsOn')}
          />
        </FormField>
        <FormField
          label="Fecha de cierre"
          required
          htmlFor="endsOn"
          hint="Debe ser posterior al inicio."
          error={errors.endsOn?.message}
        >
          <Input
            id="endsOn"
            type="date"
            aria-required="true"
            aria-invalid={!!errors.endsOn}
            {...register('endsOn')}
          />
        </FormField>
      </div>
    </SectionCard>
  );
}

function FieldsSection() {
  const {
    control,
    setValue,
    formState: { errors },
  } = useFormContext<CampaignFormValues>();
  const selected = useWatch({ control, name: 'fieldsToUpdate' });
  return (
    <SectionCard
      title="Datos que debe actualizar"
      description="El estudiante solo verá estos campos al inscribirse."
    >
      <div className="grid sm:grid-cols-2">
        {FIELD_GROUPS.map(({ label, fields }) => (
          <CheckboxField
            key={label}
            label={label}
            checked={fields.every((field) => selected.includes(field))}
            onChange={(event) =>
              setValue('fieldsToUpdate', toggleFieldGroup(selected, fields, event.target.checked), {
                shouldDirty: true,
                shouldValidate: true,
              })
            }
          />
        ))}
      </div>
      {errors.fieldsToUpdate?.message ? (
        <p role="alert" className="text-[13px] text-danger-700">
          {errors.fieldsToUpdate.message}
        </p>
      ) : null}
    </SectionCard>
  );
}

function EmailSection() {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<CampaignFormValues>();
  const message = useWatch({ control, name: 'emailMessage' });
  return (
    <SectionCard title="Correo de confirmación">
      <div className="flex flex-col gap-1.5">
        <FormField
          label="Mensaje del correo de confirmación"
          htmlFor="emailMessage"
          error={errors.emailMessage?.message}
        >
          <Textarea
            id="emailMessage"
            rows={3}
            aria-invalid={!!errors.emailMessage}
            {...register('emailMessage')}
          />
        </FormField>
        <div className="flex flex-wrap justify-between gap-x-3 text-[13px] text-text-muted">
          <span>Texto plano. Se envía junto con la confirmación.</span>
          <CharacterCount count={message.length} max={EMAIL_MESSAGE_MAX} />
        </div>
      </div>
    </SectionCard>
  );
}

/** La tarjeta tal como la verá el estudiante, al lado del formulario. */
function CampaignPreview({
  origin,
  imageUrl,
}: {
  origin: CampaignOrigin;
  imageUrl: string | null;
}) {
  const { control } = useFormContext<CampaignFormValues>();
  const [title, description, category, startsOn, endsOn] = useWatch({
    control,
    name: ['title', 'description', 'category', 'startsOn', 'endsOn'],
  });
  const day = (value: string) => (value ? formatDate(value) : 'dd/mm/aaaa');
  return (
    <aside aria-label="Vista previa" className="max-w-md xl:sticky xl:top-6">
      <SectionCard title="Vista previa" description="Así la verá el estudiante en Mis campañas.">
        <CampaignCard
          title={title.trim() || 'Título de la campaña'}
          description={description.trim() || 'Descripción de la campaña.'}
          imageUrl={imageUrl}
          dates={endsOn || startsOn ? `${day(startsOn)} – ${day(endsOn)}` : 'Sin fechas'}
          badges={
            <>
              <CampaignOriginBadge origin={origin} />
              <CampaignCategoryBadge category={category} />
              <Badge variant="blue">Nueva</Badge>
            </>
          }
        >
          {/* Es una muestra: se ve como botón pero no hace nada. */}
          <span
            aria-hidden="true"
            className={buttonVariants({
              variant: 'accent',
              size: 'lg',
              className: 'pointer-events-none w-full',
            })}
          >
            Inscribirme
          </span>
        </CampaignCard>
      </SectionCard>
    </aside>
  );
}
