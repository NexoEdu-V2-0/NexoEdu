/**
 * Barrido lateral que se ve al iniciar sesión (HU-111F). La pantalla que entra
 * pide el barrido aquí y `LoginSweep` (montado una sola vez en main.tsx) lo dibuja.
 *
 * Va aparte de la sesión a propósito: así solo sale cuando alguien acaba de
 * ingresar, nunca al recargar la página ni al renovar el token.
 */

/** Lo que dura el barrido completo. Debe coincidir con `.login-sweep` en index.css. */
export const SWEEP_MS = 1300;
/** Momento en que el panel ya tapa toda la pantalla y se puede cambiar lo de abajo. */
export const COVERED_MS = 520;

let running = false;
const listeners = new Set<() => void>();

function setRunning(value: boolean) {
  running = value;
  listeners.forEach((notify) => notify());
}

/** Avisa a `LoginSweep` cuando empieza o termina el barrido. */
export function subscribeLoginSweep(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Indica si el barrido está en pantalla. */
export function isLoginSweepRunning(): boolean {
  return running;
}

/**
 * Deja el foco en el contenido de la pantalla nueva: el botón "Ingresar" ya no
 * existe y sin esto el teclado y el lector de pantalla quedan sin punto de partida.
 */
function focusNewScreen() {
  // Si la pantalla nueva ya puso el foco en algo, no se lo quitamos.
  if (document.activeElement && document.activeElement !== document.body) return;
  document.getElementById('contenido')?.focus({ preventScroll: true });
}

/**
 * Lanza el barrido.
 *
 * @returns Promesa que se cumple cuando la pantalla ya está tapada; ahí se navega.
 * Con "reducir movimiento" (o sin `LoginSweep` montado, como en las pruebas de
 * cada página) se cumple de una y no se anima nada.
 */
export function playLoginSweep(): Promise<void> {
  if (listeners.size === 0) return Promise.resolve();
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    // Un momento para que la pantalla nueva alcance a montarse.
    setTimeout(focusNewScreen, 100);
    return Promise.resolve();
  }

  setRunning(true);
  setTimeout(() => {
    setRunning(false);
    focusNewScreen();
  }, SWEEP_MS);
  return new Promise((resolve) => setTimeout(resolve, COVERED_MS));
}
