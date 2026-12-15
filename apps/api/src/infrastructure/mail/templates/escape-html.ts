/**
 * Escapa un texto para ponerlo dentro de HTML. Se aplica a TODO dato que llega
 * a una plantilla: el nombre de un colegio o el título de una campaña lo
 * escribe una persona, y sin esto podría meter etiquetas en el correo.
 * @param value texto a escapar (si es `undefined` queda vacío).
 */
export function escapeHtml(value: string | undefined): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Devuelve la URL escapada si es http(s); si no, `#`. Así un dato con
 * `javascript:` nunca termina en un `href`.
 * @param value URL recibida en los datos de la plantilla.
 */
export function safeHref(value: string | undefined): string {
  const url = (value ?? '').trim();
  return /^https?:\/\//i.test(url) ? escapeHtml(url) : '#';
}
