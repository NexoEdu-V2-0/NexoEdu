import { EXIT_REQUEST_TEXT_MAX_LENGTH } from '@nexoedu/shared';
import type { ComponentProps } from 'react';
import { FormField } from '@/components/ui/form-field';
import { CharacterCount, Textarea } from '@/components/ui/textarea';

/** Propiedades de {@link ExitTextField}; las demás van al `Textarea` (el `register`). */
export interface ExitTextFieldProps extends ComponentProps<'textarea'> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** Caracteres escritos, para el contador. */
  count: number;
}

/** Texto obligatorio con contador: el motivo del trámite y la respuesta del colegio. */
export function ExitTextField({ id, label, hint, error, count, ...props }: ExitTextFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <FormField label={label} htmlFor={id} required hint={hint} error={error}>
        <Textarea id={id} rows={4} aria-invalid={!!error} {...props} />
      </FormField>
      <div className="flex justify-end text-[13px] text-text-muted">
        <CharacterCount count={count} max={EXIT_REQUEST_TEXT_MAX_LENGTH} />
      </div>
    </div>
  );
}
