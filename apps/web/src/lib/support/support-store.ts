/** Acceso de modo soporte abierto por el superadmin (HU-21F). */
export interface SupportAccess {
  tenantId: string;
  tenantName: string;
  /** Cuándo vence, en ISO 8601. */
  expiresAt: string;
}

// Vive solo en memoria, igual que el access token: al recargar se sale del modo
// soporte y hay que pedir un acceso nuevo, con su motivo.
let current: SupportAccess | null = null;
const listeners = new Set<() => void>();

/** Acceso abierto, o `null` si no se está en modo soporte. */
export function getSupportAccess(): SupportAccess | null {
  return current;
}

/**
 * Abre el modo soporte, o lo cierra con `null`.
 *
 * @param access Colegio al que se entra y cuándo vence.
 */
export function setSupportAccess(access: SupportAccess | null): void {
  current = access;
  listeners.forEach((listener) => listener());
}

/**
 * Avisa cada vez que se abre o se cierra el modo soporte.
 *
 * @returns Función para dejar de escuchar.
 */
export function subscribeSupportAccess(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
