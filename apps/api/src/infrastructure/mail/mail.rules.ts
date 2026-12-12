/**
 * Oculta casi todo un correo para poder escribirlo en un log sin exponer a la
 * persona: `rectora@colegio.edu.co` queda `r*****@c***.edu.co`. Se conserva la
 * primera letra de cada parte para que alguien del equipo pueda reconocerlo.
 * @param email correo a ocultar.
 * @returns el correo enmascarado, o `***` si no tiene forma de correo.
 */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0 || at === email.length - 1) return '***';
  const user = email.slice(0, at);
  const domain = email.slice(at + 1);
  const dot = domain.indexOf('.');
  const domainName = dot === -1 ? domain : domain.slice(0, dot);
  const domainRest = dot === -1 ? '' : domain.slice(dot);
  return `${hideAfterFirst(user)}@${hideAfterFirst(domainName)}${domainRest}`;
}

/** Deja la primera letra y cambia el resto por asteriscos. */
function hideAfterFirst(text: string): string {
  return text.charAt(0) + '*'.repeat(Math.max(text.length - 1, 1));
}
