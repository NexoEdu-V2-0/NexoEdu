/**
 * Palabras que delatan un dato que nunca debe quedar en la auditoría. Se
 * comparan sin distinguir mayúsculas, así `newPassword` o `refreshToken` también caen.
 */
const FORBIDDEN_KEY_PARTS = ['password', 'token', 'secret'];

/**
 * Quita de `metadata` las claves que parecen contraseñas, tokens o secretos.
 *
 * Es una red de seguridad: quien llama a `AuditService.log()` no debería
 * mandar esos datos, pero si se le escapa uno, no queda guardado para siempre
 * (la auditoría no se edita ni se borra).
 *
 * @param metadata datos extra que se quieren guardar.
 * @returns una copia sin las claves prohibidas, o `undefined` si no venía nada.
 */
export function sanitizeAuditMetadata(
  metadata: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!metadata) return undefined;
  return Object.fromEntries(
    Object.entries(metadata).filter(([key]) => {
      const lower = key.toLowerCase();
      return !FORBIDDEN_KEY_PARTS.some((part) => lower.includes(part));
    }),
  );
}
