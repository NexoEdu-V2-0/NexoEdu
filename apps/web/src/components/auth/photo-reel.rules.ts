/** Segundos que manda cada foto antes de que entre la siguiente. */
export const PHOTO_SECONDS = 6;
/** Segundos que dura el fundido entre dos fotos. */
export const FADE_SECONDS = 1.5;
/** Cuánto se acerca cada foto mientras está en pantalla (1.08 = 8 %). */
const MAX_ZOOM = 1.08;

/** Una foto que hay que dibujar en este instante. */
export interface ReelLayer {
  /** Posición de la foto en la lista. */
  index: number;
  /** Acercamiento de la foto, desde 1. */
  zoom: number;
  /** Opacidad, de 0 a 1. */
  opacity: number;
}

/**
 * Dice qué fotos se ven en un momento del carrete. Casi siempre es una sola;
 * durante el fundido son dos: la que sale (debajo) y la que entra (encima).
 *
 * @param seconds Segundos desde que arrancó el carrete.
 * @param count Cuántas fotos hay. Al terminar la última vuelve a la primera.
 * @returns Las fotos en el orden en que se dibujan.
 */
export function reelLayers(seconds: number, count: number): ReelLayer[] {
  const slot = Math.floor(seconds / PHOTO_SECONDS);
  const layers = [layerOf(slot, seconds, count, 1)];

  const fadeStart = (slot + 1) * PHOTO_SECONDS - FADE_SECONDS;
  if (seconds > fadeStart) {
    const progress = (seconds - fadeStart) / FADE_SECONDS;
    // Curva suave (smoothstep): el cambio arranca y termina despacio.
    const opacity = progress * progress * (3 - 2 * progress);
    layers.push(layerOf(slot + 1, seconds, count, opacity));
  }
  return layers;
}

function layerOf(slot: number, seconds: number, count: number, opacity: number): ReelLayer {
  // Una foto empieza a verse durante el fundido de la anterior; la primera, en 0.
  const visibleSince = Math.max(0, slot * PHOTO_SECONDS - FADE_SECONDS);
  const elapsed = seconds - visibleSince;
  const zoom = 1 + (MAX_ZOOM - 1) * (elapsed / (PHOTO_SECONDS + FADE_SECONDS));
  return { index: slot % count, zoom, opacity };
}
