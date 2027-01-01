import { createContext, useContext, useEffect, useState, type ComponentProps } from 'react';

/** Cuánto duran los números subiendo y las barras llenándose. */
export const INTRO_MS = 900;

const IntroContext = createContext(false);

/**
 * Contenedor de los tableros: los números suben y las barras se llenan una sola vez,
 * cuando aparece. Lo que se monte o cambie después (por un filtro) sale de una.
 */
export function IntroAnimation(props: ComponentProps<'div'>) {
  const [active, setActive] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches ?? false,
  );

  useEffect(() => {
    if (!active) return;
    // Un poco más que la animación, para no cortarla al final.
    const timer = setTimeout(() => setActive(false), INTRO_MS + 100);
    return () => clearTimeout(timer);
  }, [active]);

  return (
    <IntroContext value={active}>
      {/* Las barras se animan en index.css mientras exista este atributo. */}
      <div data-intro={active || undefined} {...props} />
    </IntroContext>
  );
}

// Solo cifras sueltas: "1.234" o "58 %". "menos de 5" y "—" no entran.
const NUMBER = /^(\d+|\d{1,3}(?:\.\d{3})+)( %)?$/;
const format = new Intl.NumberFormat('es-CO');

/**
 * Una cifra que sube desde cero dentro de {@link IntroAnimation}. El lector de
 * pantalla solo recibe el valor final.
 *
 * @param props.text La cifra ya formateada; si no es un número, se muestra tal cual.
 */
export function CountUp({ text }: { text: string }) {
  const intro = useContext(IntroContext);
  const [initial] = useState(text);
  const [progress, setProgress] = useState(() => (intro && NUMBER.test(text) ? 0 : 1));
  const [animate] = useState(progress === 0);

  useEffect(() => {
    if (!animate) return;
    let frame = 0;
    let start: number | undefined;
    function step(now: number) {
      start ??= now;
      const time = Math.min(1, (now - start) / INTRO_MS);
      // Frena al final (ease-out cúbico).
      setProgress(1 - (1 - time) ** 3);
      if (time < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [animate]);

  const match = NUMBER.exec(text);
  // Si el dato cambió a mitad de camino, se muestra el nuevo sin animar.
  if (progress >= 1 || text !== initial || !match) return text;

  const value = Number(match[1]!.replaceAll('.', ''));
  return (
    <>
      <span aria-hidden="true">
        {format.format(Math.round(value * progress))}
        {match[2]}
      </span>
      <span className="sr-only">{text}</span>
    </>
  );
}
