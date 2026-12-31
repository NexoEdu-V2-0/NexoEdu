import type { CampaignCategory } from '@nexoedu/shared';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CAMPAIGN_CATEGORY_LABELS } from '../campaigns.rules';

/** Filtro por tipo de campaña de las listas. `''` significa todos. */
export function CategoryFilter({
  value,
  onChange,
  className,
}: {
  value: CampaignCategory | '';
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next ?? '')}>
      <SelectTrigger aria-label="Tipo de campaña" className={className}>
        <SelectValue>{value ? CAMPAIGN_CATEGORY_LABELS[value] : 'Todos los tipos'}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="">Todos los tipos</SelectItem>
        {Object.entries(CAMPAIGN_CATEGORY_LABELS).map(([category, label]) => (
          <SelectItem key={category} value={category}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
