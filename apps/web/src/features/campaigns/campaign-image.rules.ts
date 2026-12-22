/** Formatos que acepta la API para la portada. */
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';

const MAX_BYTES = 2 * 1024 * 1024;

/**
 * Revisa la portada antes de subirla. Es para avisar rápido: la API vuelve a
 * revisar el contenido real del archivo.
 *
 * @returns El error para mostrar, o `null` si sirve.
 */
export function campaignImageError(file: File): string | null {
  if (!IMAGE_ACCEPT.split(',').includes(file.type)) return 'La imagen debe ser JPG, PNG o WebP.';
  if (file.size > MAX_BYTES) return 'La imagen no puede pesar más de 2 MB.';
  return null;
}

/** Peso para mostrar: "1,4 MB" o "212 KB". */
export function imageSizeLabel(bytes: number): string {
  const inMb = bytes >= 1024 * 1024;
  const value = bytes / (inMb ? 1024 * 1024 : 1024);
  const digits = inMb ? 1 : 0;
  return `${new Intl.NumberFormat('es-CO', { maximumFractionDigits: digits }).format(value)} ${inMb ? 'MB' : 'KB'}`;
}
