import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { NotFoundNumber } from './not-found/NotFoundNumber';

const DISTRICT_LOGO = '/branding/alcaldia/alcaldia-logo-horizontal-negative.svg';

// Anillos de fondo (radios del diseño de escritorio). Se dibujan en un SVG centrado
// que se achica a la mitad en celular, y `non-scaling-stroke` mantiene el grosor.
const RINGS = [
  { radius: 260, stroke: '#ffffff', opacity: 0.08, dash: undefined },
  { radius: 360, stroke: '#ffd400', opacity: 0.35, dash: '3 9' },
  { radius: 470, stroke: '#ffffff', opacity: 0.05, dash: undefined },
];

/**
 * Se muestra cuando la ruta no existe.
 * Pantalla completa y pública: no usa el layout con menú porque quien llega aquí
 * puede no tener sesión.
 */
export function NotFoundPage() {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[radial-gradient(ellipse_75%_75%_at_50%_40%,#1d3550,#0f1c2b)] text-white">
      {/* Puntos de fondo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_2px_2px,rgb(255_255_255/0.07)_1.2px,transparent_1.6px)] bg-size-[28px_28px]"
      />
      <svg
        aria-hidden="true"
        viewBox="-470 -470 940 940"
        className="pointer-events-none absolute top-[40%] left-1/2 w-[470px] -translate-x-1/2 -translate-y-1/2 md:w-[940px]"
      >
        {RINGS.map((ring) => (
          <circle
            key={ring.radius}
            r={ring.radius}
            fill="none"
            stroke={ring.stroke}
            strokeOpacity={ring.opacity}
            strokeWidth="1.5"
            strokeDasharray={ring.dash}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {/* Isotipo gigante casi invisible, como marca de agua */}
      <img
        src="/nexoedu-isotipo-negative-nobg.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -right-[66px] -bottom-[31px] w-[300px] opacity-[0.03] md:-right-[114px] md:-bottom-[54px] md:w-[520px]"
      />

      <header className="absolute inset-x-5 top-1.5 flex justify-center md:inset-x-auto md:top-3.5 md:left-[46px] md:items-center md:gap-[22px]">
        <img
          src="/nexoedu-logo-negative-nobg.svg"
          alt="NexoEdu"
          className="block h-[58px] w-auto md:h-[73px]"
        />
        <span aria-hidden="true" className="hidden h-[46px] w-px bg-white/35 md:block" />
        <img
          src={DISTRICT_LOGO}
          alt="Alcaldía de Barranquilla"
          className="hidden w-[220px] md:block"
        />
      </header>

      <main className="relative flex flex-1 flex-col items-center justify-center px-5 pt-20 pb-[110px] text-center md:px-14 md:pb-10">
        <p className="sr-only">Error 404.</p>
        <NotFoundNumber />
        {/* Franja tricolor sobre fondo oscuro: el primer tercio va en rojo para que se vea */}
        <div aria-hidden="true" className="mt-5 flex justify-center md:mt-7">
          <span className="h-1.5 w-9 rounded-l-[3px] bg-status-danger md:w-12" />
          <span className="h-1.5 w-9 bg-baq-yellow-400 md:w-12" />
          <span className="h-1.5 w-9 rounded-r-[3px] bg-baq-green-500 md:w-12" />
        </div>
        <h1 className="font-brand mt-[18px] text-[28px] leading-[1.15] font-bold text-white md:mt-6 md:text-[40px]">
          Esta página no existe
        </h1>
        <p className="mx-auto mt-2.5 max-w-[300px] text-base leading-relaxed text-baq-blue-100 md:mt-3.5 md:max-w-[480px] md:text-lg">
          La dirección que buscas no existe o fue movida. Revisa el enlace o vuelve al inicio.
        </p>
        <div className="mt-7 flex w-full justify-center md:mt-8">
          <Link
            to="/"
            className={buttonVariants({
              variant: 'accent',
              size: 'lg',
              className: 'w-full px-7 md:w-auto',
            })}
          >
            <ChevronLeft aria-hidden="true" data-icon="inline-start" />
            Volver al inicio
          </Link>
        </div>
      </main>

      <footer className="absolute inset-x-0 bottom-5 px-4 text-center text-xs text-baq-blue-300 md:bottom-8 md:text-[13px]">
        {/* En el celular no cabe arriba: va sobre el pie */}
        <img
          src={DISTRICT_LOGO}
          alt="Alcaldía de Barranquilla"
          className="mx-auto mb-2 w-33 md:hidden"
        />
        © 2026 Alcaldía de Barranquilla · Secretaría de Educación
      </footer>
    </div>
  );
}
