import { CAMPAIGN_DOCUMENT_MAX_MB } from '@nexoedu/shared';
import { useFormContext, useWatch } from 'react-hook-form';
import { Callout } from '@/components/ui/callout';
import { CheckboxField } from '@/components/ui/checkbox';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SectionCard } from '@/components/ui/section-card';
import { Textarea } from '@/components/ui/textarea';
import type { CampaignFormValues } from '../campaign-form.rules';
import { DOCUMENT_ACCEPT, documentFileError } from '../document.rules';
import { FilePicker } from './FilePicker';

/**
 * Documento de la campaña en el formulario de la institución.
 * @param stored `true` si la campaña ya tenía uno guardado.
 */
export function DocumentSection({ stored }: { stored: boolean }) {
  const {
    control,
    register,
    setError,
    setValue,
    formState: { errors },
  } = useFormContext<CampaignFormValues>();
  const document = useWatch({ control, name: 'document' });
  const error = errors.document;

  function choose(file: File) {
    const problem = documentFileError(file, DOCUMENT_ACCEPT);
    if (problem) {
      setError('document.file', { message: problem });
      return;
    }
    setValue('document.file', file, { shouldDirty: true, shouldValidate: true });
    // El nombre del archivo suele ser el del documento: se propone y se puede cambiar.
    if (!document.name) setValue('document.name', file.name.replace(/\.pdf$/i, ''));
  }

  return (
    <SectionCard
      title="Documento"
      description="Una autorización, un reglamento, una ficha de inscripción: lo que necesite la campaña."
    >
      <CheckboxField label="Agregar un documento" {...register('document.enabled')} />
      {document.enabled ? (
        <>
          <FilePicker
            label="Documento en PDF"
            accept={DOCUMENT_ACCEPT}
            file={document.file}
            emptyText={stored ? 'Documento actual' : 'Elige el archivo para descargar'}
            chooseLabel={stored ? 'Cambiar PDF' : 'Elegir PDF'}
            error={error?.file?.message}
            onChoose={choose}
          />
          <p className="-mt-2 text-[13px] text-text-muted">
            Un PDF de hasta {CAMPAIGN_DOCUMENT_MAX_MB} MB, sin datos de estudiantes.
          </p>
          <FormField
            label="Nombre del documento"
            required
            htmlFor="document-name"
            error={error?.name?.message}
          >
            <Input
              id="document-name"
              autoComplete="off"
              placeholder="Autorización de salida"
              aria-required="true"
              aria-invalid={!!error?.name}
              {...register('document.name')}
            />
          </FormField>
          <CheckboxField
            label="El estudiante debe devolverlo"
            hint="Lleno o firmado. Sin marcar, solo lo descarga."
            {...register('document.mustReturn')}
          />
          {document.mustReturn ? (
            <FormField
              label="Fecha límite"
              optional
              htmlFor="document-due"
              hint="Sin fecha, lo puede subir hasta el cierre de la campaña."
            >
              <Input
                id="document-due"
                type="date"
                className="sm:w-56"
                {...register('document.dueDate')}
              />
            </FormField>
          ) : null}
          <FormField
            label="Indicaciones"
            optional
            htmlFor="document-instructions"
            error={error?.instructions?.message}
          >
            <Textarea
              id="document-instructions"
              rows={2}
              placeholder="Debe llevar la firma del acudiente."
              aria-invalid={!!error?.instructions}
              {...register('document.instructions')}
            />
          </FormField>
          <Callout tone="info">
            Pide solo lo necesario. Lo que suba cada estudiante lo ven únicamente ese estudiante y
            tu institución.
          </Callout>
        </>
      ) : null}
    </SectionCard>
  );
}
