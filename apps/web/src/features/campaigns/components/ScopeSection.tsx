import { CampaignScope, type Locality } from '@nexoedu/shared';
import { useFormContext, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { useScopeTenants } from '../api';
import type { CampaignFormValues } from '../campaign-form.rules';
import { RadioCards } from './RadioCards';
import { ToggleChips } from './ToggleChips';

const SCOPE_OPTIONS = [
  {
    value: CampaignScope.ALL,
    label: 'Todas las instituciones',
    hint: 'La ven los elegibles de todas las instituciones activas.',
  },
  {
    value: CampaignScope.LOCALITIES,
    label: 'Por localidad de la institución',
    hint: 'Las instituciones ubicadas en las localidades que marques.',
  },
  {
    value: CampaignScope.TENANTS,
    label: 'Instituciones específicas',
    hint: 'Eliges cada institución de la lista.',
  },
];

/** A qué colegios llega una campaña distrital. */
export function ScopeSection({ localities, locked }: { localities: Locality[]; locked: boolean }) {
  const {
    control,
    setValue,
    formState: { errors },
  } = useFormContext<CampaignFormValues>();
  const scope = useWatch({ control, name: 'scope' });
  const localityIds = useWatch({ control, name: 'scopeLocalityIds' });
  const change = { shouldDirty: true, shouldValidate: true };

  return (
    <SectionCard title="Alcance" description="A qué instituciones llega la campaña.">
      <RadioCards
        name="scope"
        label="Alcance"
        hideLabel
        options={SCOPE_OPTIONS}
        value={scope}
        disabled={locked}
        onChange={(value) => setValue('scope', value, { shouldDirty: true })}
      />
      {scope === CampaignScope.LOCALITIES ? (
        <>
          <ToggleChips
            label="Localidades de las instituciones"
            options={localities.map(({ id, name }) => ({ value: id, label: name }))}
            selected={localityIds}
            onChange={(ids) => setValue('scopeLocalityIds', ids, change)}
            disabled={locked}
            error={errors.scopeLocalityIds?.message}
          />
          <p className="text-[13px] text-text-muted">
            Aquí es la localidad de la <strong>institución</strong>; abajo, en los criterios, es la
            de residencia del estudiante.
          </p>
        </>
      ) : null}
      {scope === CampaignScope.TENANTS ? <TenantPicker locked={locked} /> : null}
    </SectionCard>
  );
}

function TenantPicker({ locked }: { locked: boolean }) {
  const {
    control,
    setValue,
    formState: { errors },
  } = useFormContext<CampaignFormValues>();
  const selected = useWatch({ control, name: 'scopeTenantIds' });
  const tenants = useScopeTenants(true);

  if (tenants.isPending) return <Skeleton className="h-32 w-full" />;
  if (tenants.isError) {
    return (
      <div className="flex flex-wrap items-center gap-3 text-text-secondary">
        No pudimos cargar las instituciones.
        <Button type="button" variant="outline" onClick={() => tenants.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  }

  return (
    <fieldset disabled={locked} className="flex flex-col gap-1.5">
      <legend className="mb-1.5 font-medium">Instituciones</legend>
      <div className="max-h-64 overflow-y-auto rounded-xl border border-border-subtle px-3 pt-3">
        {tenants.data.map((tenant) => (
          <CheckboxField
            key={tenant.id}
            label={tenant.name}
            hint={tenant.locality.name}
            checked={selected.includes(tenant.id)}
            onChange={(event) =>
              setValue(
                'scopeTenantIds',
                event.target.checked
                  ? [...selected, tenant.id]
                  : selected.filter((id) => id !== tenant.id),
                { shouldDirty: true, shouldValidate: true },
              )
            }
          />
        ))}
      </div>
      {errors.scopeTenantIds?.message ? (
        <p role="alert" className="text-[13px] text-danger-700">
          {errors.scopeTenantIds.message}
        </p>
      ) : null}
    </fieldset>
  );
}
