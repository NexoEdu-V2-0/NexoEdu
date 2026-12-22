import type { ReactNode } from 'react';

/** Propiedades de las ilustraciones de {@link StatTile}. */
export interface StatIllustrationProps {
  className?: string;
}

/*
 * Ilustraciones del sistema de diseño. Son siluetas del color del texto en capas
 * de distinta opacidad; los trazos interiores usan el color de la tarjeta para
 * que parezcan recortados. Son adorno, así que el lector de pantalla las salta.
 */
function Illustration({ className, children }: StatIllustrationProps & { children: ReactNode }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 160 120" fill="currentColor" className={className}>
      {children}
    </svg>
  );
}

/** Grupo de estudiantes, para la tarjeta azul de elegibles. */
export function PeopleIllustration({ className }: StatIllustrationProps) {
  return (
    <Illustration className={className}>
      <g opacity=".14">
        <circle cx="40" cy="64" r="14" />
        <path d="M12 120c0-20 12-32 28-32s28 12 28 32z" />
        <circle cx="124" cy="64" r="14" />
        <path d="M96 120c0-20 12-32 28-32s28 12 28 32z" />
      </g>
      <g opacity=".26">
        <circle cx="82" cy="44" r="20" />
        <path d="M46 120c0-26 16-48 36-48s36 22 36 48z" />
      </g>
      <path
        d="M64 120c4-11 10-16 18-16s14 5 18 16"
        fill="none"
        strokeOpacity=".35"
        strokeWidth="3"
        strokeLinecap="round"
        className="stroke-baq-blue-500"
      />
      <circle cx="142" cy="14" r="4" opacity=".3" />
      <circle cx="20" cy="22" r="3" opacity=".25" />
    </Illustration>
  );
}

/** Formulario con lista de chequeo y lápiz, para la tarjeta amarilla de inscritos. */
export function FormIllustration({ className }: StatIllustrationProps) {
  return (
    <Illustration className={className}>
      <rect
        x="86"
        y="12"
        width="56"
        height="76"
        rx="10"
        transform="rotate(10 114 50)"
        opacity=".14"
      />
      <rect x="40" y="10" width="74" height="100" rx="12" opacity=".26" />
      <rect x="64" y="4" width="26" height="14" rx="6" opacity=".4" />
      <path
        d="M54 40l5 5 9-10M76 40h24M54 62l5 5 9-10M76 62h24M54 84h14M76 84h24"
        fill="none"
        strokeOpacity=".55"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-baq-yellow-400"
      />
      <path d="M120 78l22-22 10 10-22 22-14 4z" opacity=".3" />
    </Illustration>
  );
}

/** Sello con chulo y destellos, para la tarjeta verde de actualizados. */
export function CheckIllustration({ className }: StatIllustrationProps) {
  return (
    <Illustration className={className}>
      <circle cx="86" cy="62" r="58" opacity=".12" />
      <circle cx="86" cy="62" r="42" opacity=".24" />
      <path
        d="M66 64l15 15 28-32"
        fill="none"
        strokeOpacity=".7"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-baq-green-600"
      />
      <path
        d="M20 70v12M14 76h12M146 92v10M141 97h10"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".35"
      />
      <circle cx="18" cy="96" r="4" opacity=".3" />
    </Illustration>
  );
}

/** Reloj, para la tarjeta roja de los que faltan. */
export function ClockIllustration({ className }: StatIllustrationProps) {
  return (
    <Illustration className={className}>
      <circle cx="84" cy="64" r="58" opacity=".12" />
      <circle cx="84" cy="64" r="44" opacity=".24" />
      <g fill="none" strokeLinecap="round" className="stroke-danger-700">
        <path d="M84 38v26l18 12" strokeOpacity=".6" strokeWidth="5" />
        <path d="M84 26v6M84 96v6M52 64h6M110 64h6" strokeOpacity=".4" strokeWidth="3" />
      </g>
      <circle cx="84" cy="64" r="5" opacity=".5" />
      <circle cx="24" cy="30" r="4" opacity=".3" />
      <circle cx="144" cy="18" r="3" opacity=".25" />
    </Illustration>
  );
}
