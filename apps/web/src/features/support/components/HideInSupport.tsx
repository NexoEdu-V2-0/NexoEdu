import type { ReactNode } from 'react';
import { useReadOnly } from '@/lib/support/use-support-mode';

/**
 * Esconde las acciones que escriben mientras se ve un colegio en modo soporte.
 * Es solo experiencia de usuario: la API también las rechaza.
 */
export function HideInSupport({ children }: { children: ReactNode }) {
  return useReadOnly() ? null : children;
}
