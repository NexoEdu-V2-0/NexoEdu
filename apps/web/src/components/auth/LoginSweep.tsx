import { useSyncExternalStore } from 'react';
import { isLoginSweepRunning, subscribeLoginSweep } from '@/lib/auth/login-sweep';

// Cada capa es la misma ola, un poco más ancha que la de encima, para que en los
// bordes asomen los colores de la franja. El lienzo mide 1400 de ancho y la
// pantalla ocupa de 200 a 1200; el azul nunca entra en ese tramo, así la tapa toda.
const WAVES = [
  {
    fill: 'fill-baq-yellow-400',
    d: 'M110 0H1230C1340 170 1140 330 1250 500S1340 830 1230 1000H110C0 830 200 670 90 500S0 170 110 0Z',
  },
  {
    fill: 'fill-baq-green-500',
    d: 'M150 0H1215C1305 180 1135 320 1225 500S1305 820 1215 1000H185C95 820 265 680 175 500S60 180 150 0Z',
  },
  {
    fill: 'fill-baq-blue-600',
    d: 'M195 0H1202C1270 190 1200 310 1205 500S1270 810 1202 1000H198C130 810 200 690 195 500S130 190 195 0Z',
  },
];

/**
 * Panel que cruza la pantalla de izquierda a derecha al iniciar sesión (HU-111F).
 * Es solo decoración: el lector de pantalla no lo ve.
 */
export function LoginSweep() {
  const running = useSyncExternalStore(subscribeLoginSweep, isLoginSweepRunning);
  if (!running) return null;

  return (
    // Mientras pasa, recibe los clics para que no se toque algo que aún no se ve.
    <div
      aria-hidden="true"
      data-testid="login-sweep"
      className="fixed inset-0 z-100 overflow-hidden"
    >
      <svg
        viewBox="0 0 1400 1000"
        preserveAspectRatio="none"
        className="login-sweep absolute inset-y-0 -left-[20%] h-full w-[140%]"
      >
        {WAVES.map((wave) => (
          <path key={wave.fill} className={wave.fill} d={wave.d} />
        ))}
      </svg>
    </div>
  );
}
