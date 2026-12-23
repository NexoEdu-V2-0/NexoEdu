import type { CampaignDetail, Locality } from '@nexoedu/shared';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/** Propiedades de {@link DistrictFilters}. */
export interface DistrictFiltersProps {
  localities: Locality[];
  campaigns: CampaignDetail[];
  localityId: number | undefined;
  campaignId: string | undefined;
  /** Cambia un filtro; vacío lo quita. */
  onChange: (key: 'localityId' | 'campaignId', value: string) => void;
}

/** Filtros de campaña distrital y localidad del tablero. */
export function DistrictFilters({
  localities,
  campaigns,
  localityId,
  campaignId,
  onChange,
}: DistrictFiltersProps) {
  return (
    <>
      <FilterSelect
        label="Campaña distrital"
        all="Todas las campañas"
        value={campaignId ?? ''}
        options={campaigns.map(({ id, title }) => ({ value: id, label: title }))}
        onChange={(value) => onChange('campaignId', value)}
      />
      <FilterSelect
        label="Localidad"
        all="Todas las localidades"
        value={localityId ? String(localityId) : ''}
        options={localities.map(({ id, name }) => ({ value: String(id), label: name }))}
        onChange={(value) => onChange('localityId', value)}
      />
    </>
  );
}

function FilterSelect({
  label,
  all,
  value,
  options,
  onChange,
}: {
  label: string;
  /** Texto de la opción sin filtro. */
  all: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next ?? '')}>
      <SelectTrigger aria-label={label} className="w-full data-[size=default]:h-11 sm:w-56">
        <SelectValue>{options.find((option) => option.value === value)?.label ?? all}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="">{all}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
