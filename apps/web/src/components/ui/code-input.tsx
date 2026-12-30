import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { cleanCode, CODE_LENGTH } from './code-input.rules';

/** Propiedades de {@link CodeInput}. */
export interface CodeInputProps extends Omit<
  ComponentProps<'input'>,
  'value' | 'onChange' | 'type'
> {
  value: string;
  /** Recibe solo dígitos, máximo seis. */
  onChange: (code: string) => void;
  /** `glass` va sobre las fotos de las pantallas de cuenta. */
  tone?: 'default' | 'glass';
}

const CELL_TONES = {
  default: {
    cell: 'border border-input bg-white text-baq-blue-600',
    active:
      'group-focus-within/code:border-ring group-focus-within/code:ring-3 group-focus-within/code:ring-ring/50',
    invalid: 'border-destructive',
  },
  glass: {
    cell: 'bg-white/17 text-white backdrop-blur-[14px] wide:h-16 wide:w-13',
    active:
      'group-focus-within/code:bg-white/25 group-focus-within/code:ring-3 group-focus-within/code:ring-white/55',
    invalid: 'bg-status-danger/25 ring-2 ring-danger-200/90',
  },
} as const;

/**
 * Campo del código de 6 dígitos, dibujado como seis casillas.
 *
 * Por debajo es un solo `<input>` invisible encima de las casillas. Así pegar el
 * código, borrar y el autocompletado del celular funcionan solos, y el lector de
 * pantalla encuentra un campo y no seis.
 */
export function CodeInput({
  value,
  onChange,
  tone = 'default',
  className,
  ...props
}: CodeInputProps) {
  const styles = CELL_TONES[tone];
  const activeCell = Math.min(value.length, CODE_LENGTH - 1);
  return (
    <div className={cn('group/code relative w-fit', className)}>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        className="absolute inset-0 z-1 size-full cursor-text opacity-0"
        value={value}
        onChange={(event) => onChange(cleanCode(event.target.value))}
        // El cursor no se ve: lo dejamos siempre al final para que nadie escriba en la mitad.
        onSelect={({ currentTarget: input }) => {
          const { selectionStart: start, selectionEnd: end, value: text } = input;
          if (start === end && end !== text.length) {
            input.setSelectionRange(text.length, text.length);
          }
        }}
        {...props}
      />
      <div aria-hidden="true" className="flex gap-2">
        {Array.from({ length: CODE_LENGTH }, (_, index) => (
          <span
            key={index}
            className={cn(
              'flex h-14 w-11 items-center justify-center rounded-[14px] font-brand text-2xl font-semibold transition-[background-color,box-shadow]',
              styles.cell,
              props['aria-invalid'] && styles.invalid,
              index === activeCell && styles.active,
            )}
          >
            {value[index]}
          </span>
        ))}
      </div>
    </div>
  );
}
