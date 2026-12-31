import type { CatalogsResponse, StudentStatus } from '@nexoedu/shared';
import { useFormContext, useWatch } from 'react-hook-form';
import { DismissibleCallout } from '@/components/ui/dismissible-callout';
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
import { neighborhoodsByLocality } from '@/features/catalogs/catalogs.rules';
import { STUDENT_STATUS_VIEW } from '@/features/students/students.rules';
import type { CampaignFormValues } from '../campaign-form.rules';
import { ToggleChips } from './ToggleChips';

const STATUS_OPTIONS = (Object.keys(STUDENT_STATUS_VIEW) as StudentStatus[]).map((status) => ({
  value: status,
  label: STUDENT_STATUS_VIEW[status].label,
}));

/** Criterios de elegibilidad. Se bloquean cuando la campaña ya empezó. */
export function CriteriaSection({
  title,
  catalogs,
  locked,
}: {
  title: string;
  catalogs: CatalogsResponse;
  locked: boolean;
}) {
  const {
    control,
    register,
    setValue,
    formState: { errors },
  } = useFormContext<CampaignFormValues>();
  const values = useWatch({ control }) as CampaignFormValues;
  const localityId = values.localityIds[0];
  const neighborhoods = neighborhoodsByLocality(catalogs.neighborhoods, localityId ?? null);
  const change = { shouldDirty: true, shouldValidate: true };

  return (
    <SectionCard title={title} description="Criterios de elegibilidad.">
      {locked ? (
        <DismissibleCallout id="started-campaign" tone="info" title="Esta campaña ya empezó.">
          Los criterios y el alcance no se pueden cambiar para que nadie que ya se inscribió deje de
          ser elegible. Sí puedes editar el título, la descripción, el mensaje del correo y el
          cierre.
        </DismissibleCallout>
      ) : null}
      <ToggleChips
        label="Grados"
        options={catalogs.grades.map(({ code, name }) => ({ value: code, label: name }))}
        selected={values.grades}
        onChange={(grades) => setValue('grades', grades, change)}
        disabled={locked}
        selectAll
      />
      <ToggleChips
        label="Estado del estudiante"
        options={STATUS_OPTIONS}
        selected={values.statuses}
        onChange={(statuses) => setValue('statuses', statuses, change)}
        disabled={locked}
      />
      <ToggleChips
        label="Género"
        options={catalogs.genders.map(({ code, name }) => ({ value: code, label: name }))}
        selected={values.genderCodes}
        onChange={(genderCodes) => setValue('genderCodes', genderCodes, change)}
        disabled={locked}
      />
      <div className="grid items-start gap-4 *:min-w-0 sm:grid-cols-2">
        <FormField label="Localidad de residencia" htmlFor="criteria-locality">
          <Select
            value={localityId ? String(localityId) : ''}
            onValueChange={(value) => {
              setValue('localityIds', value ? [Number(value)] : [], change);
              // El barrio elegido antes es de otra localidad.
              setValue('neighborhoodIds', [], change);
            }}
            disabled={locked}
          >
            <SelectTrigger id="criteria-locality" className="w-full">
              <SelectValue>
                {selectionLabel(values.localityIds, catalogs.localities, 'Todas')}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Todas</SelectItem>
              {catalogs.localities.map((locality) => (
                <SelectItem key={locality.id} value={String(locality.id)}>
                  {locality.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField
          label="Barrio"
          htmlFor="criteria-neighborhood"
          hint="Se filtra por la localidad elegida."
        >
          <Select
            value={values.neighborhoodIds[0] ? String(values.neighborhoodIds[0]) : ''}
            onValueChange={(value) =>
              setValue('neighborhoodIds', value ? [Number(value)] : [], change)
            }
            disabled={locked || !localityId}
          >
            <SelectTrigger id="criteria-neighborhood" className="w-full">
              <SelectValue>
                {selectionLabel(values.neighborhoodIds, catalogs.neighborhoods, 'Todos')}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Todos</SelectItem>
              {neighborhoods.map((neighborhood) => (
                <SelectItem key={neighborhood.id} value={String(neighborhood.id)}>
                  {neighborhood.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Edad mínima" htmlFor="criteria-min-age" error={errors.minAge?.message}>
          <Input
            id="criteria-min-age"
            inputMode="numeric"
            autoComplete="off"
            readOnly={locked}
            aria-invalid={!!errors.minAge}
            className={locked ? 'bg-bg-subtle text-text-muted' : undefined}
            {...register('minAge')}
          />
        </FormField>
        <FormField label="Edad máxima" htmlFor="criteria-max-age" error={errors.maxAge?.message}>
          <Input
            id="criteria-max-age"
            inputMode="numeric"
            autoComplete="off"
            readOnly={locked}
            aria-invalid={!!errors.maxAge}
            className={locked ? 'bg-bg-subtle text-text-muted' : undefined}
            {...register('maxAge')}
          />
        </FormField>
      </div>
      <CheckboxField
        label="Solo estudiantes marcados «por graduarse»"
        hint="Aplica a grado 11."
        checked={values.readyToGraduate}
        disabled={locked}
        onChange={(event) => setValue('readyToGraduate', event.target.checked, change)}
      />
      <p className="text-[13px] text-text-muted">
        Lo que dejes vacío no filtra: la ven todos los que cumplan lo demás.
      </p>
    </SectionCard>
  );
}

/** Texto del select. Una campaña creada por la API puede traer varias opciones. */
function selectionLabel(ids: number[], items: { id: number; name: string }[], all: string): string {
  if (ids.length === 0) return all;
  if (ids.length > 1) return `${ids.length} seleccionadas`;
  return items.find((item) => item.id === ids[0])?.name ?? all;
}
