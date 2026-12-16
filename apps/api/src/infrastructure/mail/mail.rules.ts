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

const bogotaDateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Fecha de calendario en Bogotá (`YYYY-MM-DD`). Es la parte del día en la clave
 * del contador diario: el límite se reinicia a medianoche de Bogotá, no a la de UTC.
 * @param now instante a convertir.
 */
export function bogotaDateKey(now: Date): string {
  return bogotaDateFormat.format(now);
}

/**
 * Momento en que se reintentan los correos que pasaron el límite diario: el día
 * siguiente a las 00:05 de Bogotá. Los 5 minutos de margen evitan caer justo en
 * el cambio de contador.
 * @param now instante actual.
 * @returns la fecha UTC equivalente.
 */
export function nextDailyWindow(now: Date): Date {
  const [year, month, day] = bogotaDateKey(now).split('-').map(Number);
  // Bogotá es UTC-5 todo el año (sin horario de verano): 00:05 allá = 05:05 UTC.
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + 1, 5, 5));
}

/** Remitente de un correo: nombre opcional y dirección. */
export interface MailSender {
  name: string;
  email: string;
}

/**
 * Separa `MAIL_FROM` en nombre y dirección. Acepta `NexoEdu <a@b.co>` o solo `a@b.co`.
 * @param from valor de MAIL_FROM.
 * @throws Error si no se encuentra una dirección de correo.
 */
export function parseMailFrom(from: string): MailSender {
  const match = /^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/.exec(from.trim());
  if (match) {
    const name = (match[1] ?? '').trim().replace(/^"(.*)"$/, '$1');
    return { name: name || 'NexoEdu', email: match[2] ?? '' };
  }
  if (/^[^<>\s]+@[^<>\s]+$/.test(from.trim())) return { name: 'NexoEdu', email: from.trim() };
  throw new Error('MAIL_FROM no tiene un correo válido');
}

/**
 * Clave de Redis donde el worker cuenta los correos enviados en el día de Bogotá.
 * La usan el worker (para respetar el límite) y el pronóstico de invitaciones de la carga.
 * @param now momento de referencia.
 * @returns por ejemplo `mail:sent:2026-12-16`.
 */
export function dailyCounterKey(now: Date): string {
  return `mail:sent:${bogotaDateKey(now)}`;
}
