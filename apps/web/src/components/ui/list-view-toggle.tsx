import { ChevronDown, LayoutGrid, Table2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** Cómo se dibuja una lista en escritorio. En celular siempre son tarjetas. */
export type ListView = 'table' | 'cards';

const OPTIONS: { value: ListView; label: string; icon: typeof Table2 }[] = [
  { value: 'table', label: 'Tabla', icon: Table2 },
  { value: 'cards', label: 'Tarjetas', icon: LayoutGrid },
];

/**
 * Botón con menú «Ver como» para cambiar entre tabla y tarjetas. Solo tiene
 * sentido en pantallas anchas; quien lo use debe esconderlo en celular.
 */
export function ListViewToggle({
  value,
  onChange,
}: {
  value: ListView;
  onChange: (value: ListView) => void;
}) {
  const current = OPTIONS.find((option) => option.value === value) ?? OPTIONS[0]!;
  const CurrentIcon = current.icon;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="lg"
            className="gap-2 px-3.5 text-sm"
            aria-label={`Vista: ${current.label}`}
          />
        }
      >
        <CurrentIcon className="text-text-muted" aria-hidden="true" />
        {current.label}
        <ChevronDown className="text-text-muted" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[200px] rounded-xl p-1.5">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 pt-1 pb-1.5 text-xs font-semibold tracking-wide text-text-muted uppercase">
            Ver como
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={value}
            onValueChange={(next) => onChange(next as ListView)}
          >
            {OPTIONS.map(({ value: optionValue, label, icon: Icon }) => (
              <DropdownMenuRadioItem
                key={optionValue}
                value={optionValue}
                // Base UI deja abierto un menú de opciones al elegir; aquí ya no hay nada más que hacer.
                closeOnClick
                className="h-10 gap-2.5 rounded-lg px-3 text-[15px] data-checked:bg-bg-subtle data-checked:font-semibold"
              >
                <Icon className="text-text-muted" aria-hidden="true" />
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
