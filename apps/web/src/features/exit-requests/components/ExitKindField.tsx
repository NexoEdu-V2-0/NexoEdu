import { ExitRequestKind } from '@nexoedu/shared';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { EXIT_KIND_VIEW } from '../exit-requests.rules';

const OPTIONS = Object.values(ExitRequestKind).map((value) => ({
  value,
  label: EXIT_KIND_VIEW[value].label,
}));

/** Propiedades de {@link ExitKindField}. */
export interface ExitKindFieldProps {
  value: ExitRequestKind;
  onChange: (value: ExitRequestKind) => void;
}

/** Elige entre traslado y retiro, con la explicación de lo elegido debajo. */
export function ExitKindField({ value, onChange }: ExitKindFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[15px] font-medium">Trámite</span>
      <SegmentedControl label="Trámite" options={OPTIONS} value={value} onChange={onChange} />
      <p aria-live="polite" className="text-[13px] text-text-muted">
        {EXIT_KIND_VIEW[value].hint}
      </p>
    </div>
  );
}
