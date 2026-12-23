import { create } from 'qrcode';
import { useMemo } from 'react';
import { cn } from '@/lib/utils';

/** Propiedades de {@link QrCode}. */
export interface QrCodeProps {
  /** Texto que lleva el QR. */
  value: string;
  /** Descripción para el lector de pantalla. */
  label: string;
  className?: string;
}

// Margen blanco que piden los lectores alrededor del código, en cuadritos.
const QUIET_ZONE = 4;

/**
 * Dibuja un QR como SVG. La librería solo calcula los cuadritos y aquí se pintan:
 * su propio SVG es un texto y obligaría a usar `innerHTML`, que está prohibido.
 */
export function QrCode({ value, label, className }: QrCodeProps) {
  const { size, path } = useMemo(() => drawQr(value), [value]);
  const side = size + QUIET_ZONE * 2;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${side} ${side}`}
      shapeRendering="crispEdges"
      className={cn('bg-white text-baq-blue-600', className)}
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}

function drawQr(value: string): { size: number; path: string } {
  const { modules } = create(value, { errorCorrectionLevel: 'M' });
  let path = '';
  for (let row = 0; row < modules.size; row += 1) {
    for (let column = 0; column < modules.size; column += 1) {
      if (modules.get(row, column)) path += `M${column} ${row}h1v1h-1z`;
    }
  }
  return { size: modules.size, path };
}
