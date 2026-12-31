import { Check } from 'lucide-react';
import { hasMixedCharacters, PASSWORD_MIN_LENGTH } from '@/lib/auth/password.rules';
import { cn } from '@/lib/utils';

/**
 * Globo con los requisitos de la contraseña, que se marcan mientras se escribe.
 * Solo el largo es obligatorio; la mezcla es una sugerencia y así lo dice.
 *
 * Deja pasar los clics (`pointer-events-none`) porque se abre encima del campo
 * de confirmar: al tocar ahí, la persona sigue con ese campo.
 *
 * @param props.id Para el `aria-describedby` del campo.
 * @param props.password Lo que se está escribiendo.
 */
export function PasswordRequirements({ id, password }: { id: string; password: string }) {
  const requirements = [
    {
      text: `Mínimo ${PASSWORD_MIN_LENGTH} caracteres`,
      met: password.length >= PASSWORD_MIN_LENGTH,
    },
    {
      text: 'Sugerido: mezcla mayúsculas, números o símbolos',
      met: hasMixedCharacters(password),
    },
  ];

  return (
    <div
      id={id}
      className="pointer-events-none absolute inset-x-0 top-[calc(100%+11px)] z-10 flex animate-in flex-col gap-2.5 rounded-[18px] border border-white/20 bg-baq-blue-500 px-4 py-3.5 text-white shadow-[0_16px_36px_rgb(0_0_0/0.35)] duration-200 fade-in slide-in-from-top-1.5 motion-reduce:animate-none"
    >
      <span
        aria-hidden="true"
        className="absolute -top-2 left-[22px] size-3.5 rotate-45 rounded-tl-[3px] border-t border-l border-white/20 bg-baq-blue-500"
      />
      <p className="text-sm font-bold wide:text-base">Tu contraseña necesita</p>
      <ul className="flex flex-col gap-2">
        {requirements.map(({ text, met }) => (
          <li
            key={text}
            className={cn(
              'flex items-center gap-2.5 text-sm wide:text-base',
              met ? 'text-white' : 'text-white/80',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-[22px] shrink-0 items-center justify-center rounded-full',
                met ? 'bg-baq-green-500' : 'border-2 border-white/55',
              )}
            >
              {met ? <Check className="size-3.5" strokeWidth={3} /> : null}
            </span>
            {text}
            {met ? <span className="sr-only">(cumplido)</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
