import { useEffect, useRef } from 'react';
import { reelLayers, type ReelLayer } from './photo-reel.rules';

// Fotos de colegios del Distrito publicadas por la Alcaldía de Barranquilla.
const PHOTOS = Array.from(
  { length: 13 },
  (_, index) => `/branding/auth/photo-${String(index + 1).padStart(2, '0')}.webp`,
);

/**
 * Carrete de fotos que cubre el fondo de las pantallas de cuenta: se van
 * turnando con un fundido suave y un acercamiento lento. Es decorativo.
 *
 * Se dibuja en un `canvas` y no con CSS porque así el acercamiento queda
 * continuo; con `transform` la foto avanza a saltitos de un píxel. Debajo va la
 * primera foto como imagen normal: es lo que se ve mientras carga el carrete y
 * también lo único que se ve si la persona pidió reducir el movimiento.
 */
export function PhotoReel() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    return startReel(canvas, context);
  }, []);

  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
      <img src={PHOTOS[0]} alt="" className="absolute inset-0 size-full object-cover" />
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
    </div>
  );
}

/** Pone a andar el carrete y devuelve la función que lo detiene. */
function startReel(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D): () => void {
  const images = new Map<number, HTMLImageElement>();
  let startedAt: number | null = null;
  let frameId = 0;

  // Cada foto se pide cuando le falta poco para salir. Pedir las 13 de una vez
  // le gastaría casi 1 MB de datos a quien solo entra a escribir su clave.
  function photo(index: number): HTMLImageElement {
    let image = images.get(index);
    if (!image) {
      image = new Image();
      image.src = PHOTOS[index] ?? '';
      images.set(index, image);
    }
    return image;
  }

  function frame(now: number) {
    frameId = requestAnimationFrame(frame);
    // El reloj arranca con la primera foto ya cargada.
    if (!isReady(photo(0))) return;
    startedAt ??= now;

    fitToScreen(canvas);
    const layers = reelLayers((now - startedAt) / 1000, PHOTOS.length);
    photo(((layers[0]?.index ?? 0) + 1) % PHOTOS.length);
    // Si la que sigue no alcanzó a cargar, no se borra nada: queda la anterior.
    for (const layer of layers) drawCover(canvas, context, photo(layer.index), layer);
  }

  frameId = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(frameId);
}

function isReady(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 0;
}

/** Ajusta la resolución del canvas a su tamaño en pantalla (máximo 2x, por rendimiento). */
function fitToScreen(canvas: HTMLCanvasElement) {
  const density = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(canvas.clientWidth * density);
  const height = Math.round(canvas.clientHeight * density);
  // Cambiar el tamaño borra el canvas, así que solo se toca si de verdad cambió.
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

/** Dibuja la foto cubriendo todo el canvas, recortada al centro (como `object-cover`). */
function drawCover(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  { zoom, opacity }: ReelLayer,
) {
  if (!isReady(image) || !canvas.width || !canvas.height) return;
  const scale =
    Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight) * zoom;
  const cropWidth = canvas.width / scale;
  const cropHeight = canvas.height / scale;
  context.globalAlpha = opacity;
  context.drawImage(
    image,
    (image.naturalWidth - cropWidth) / 2,
    (image.naturalHeight - cropHeight) / 2,
    cropWidth,
    cropHeight,
    0,
    0,
    canvas.width,
    canvas.height,
  );
}
