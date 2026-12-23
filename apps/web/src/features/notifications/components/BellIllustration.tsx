import { useId } from 'react';

const ISOTIPO = '/nexoedu-isotipo-negative-nobg.svg';

// Dónde cae cada isotipo dentro de su mosaico: uno tenue que se repite siempre y
// otro más marcado, cada tres.
const BASE = [
  [0, 0],
  [11, 16],
];
const HIGHLIGHT = [
  [0, 0],
  [55, 48],
  [22, 96],
  [11, 144],
];

function Isotipos({ points }: { points: number[][] }) {
  return points.map(([x = 0, y = 0]) => (
    // El archivo trae margen alrededor del dibujo; se corre para que no lo corte el mosaico.
    <image
      key={`${x}-${y}`}
      href={ISOTIPO}
      x={x - 1.5}
      y={y - 3.4}
      width="17.8"
      height="17"
      preserveAspectRatio="xMidYMid meet"
    />
  ));
}

/** Campana verde con el patrón de la marca, para cuando no hay notificaciones. */
export function BellIllustration({ className }: { className?: string }) {
  // Los ids de un SVG son de toda la página, así que cada dibujo usa los suyos.
  const id = useId();
  return (
    <svg viewBox="0 0 200 180" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={`${id}-green`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-baq-green-500)" />
          <stop offset="0.55" stopColor="var(--color-baq-green-600)" />
          <stop offset="1" stopColor="var(--color-baq-green-800)" />
        </linearGradient>
        <pattern
          id={`${id}-base`}
          width="22"
          height="32"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-32 100 90)"
        >
          <Isotipos points={BASE} />
        </pattern>
        <pattern
          id={`${id}-highlight`}
          width="66"
          height="192"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-32 100 90)"
        >
          <Isotipos points={HIGHLIGHT} />
        </pattern>
        <clipPath id={`${id}-bell`}>
          <path transform="translate(16 0) scale(7)" d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
        </clipPath>
      </defs>
      <circle cx="100" cy="88" r="84" className="fill-baq-blue-100/80" />
      <circle cx="34" cy="150" r="9" className="fill-baq-blue-600" />
      <g clipPath={`url(#${id}-bell)`}>
        <rect width="200" height="180" fill={`url(#${id}-green)`} />
        <rect width="200" height="180" fill={`url(#${id}-base)`} opacity="0.2" />
        <rect width="200" height="180" fill={`url(#${id}-highlight)`} opacity="0.28" />
      </g>
      <rect x="86" y="134" width="28" height="12" rx="6" className="fill-baq-green-600" />
      <circle
        cx="156"
        cy="40"
        r="16"
        fill="none"
        strokeWidth="5"
        className="stroke-baq-yellow-400"
      />
    </svg>
  );
}
