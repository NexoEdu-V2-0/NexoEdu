import type { RenderedMail } from '../mail.types';
import { escapeHtml, safeHref } from './escape-html';

/** Color de marca de NexoEdu. */
const BRAND_COLOR = '#142334';

/** Partes de un correo: todo lo que cambia de una plantilla a otra. */
export interface MailContent {
  subject: string;
  /** Título grande del correo. */
  heading: string;
  /** Párrafos de texto plano; el layout los escapa. */
  paragraphs: string[];
  /** Botón opcional con enlace. */
  action?: { label: string; url: string };
}

/**
 * Arma el HTML y el texto plano de un correo con el mismo diseño para todas
 * las plantillas. Estilos en línea y sin imágenes ni fuentes externas, porque
 * muchos clientes de correo bloquean ambas cosas.
 * @param content textos de la plantilla (sin escapar).
 */
export function buildMail(content: MailContent): RenderedMail {
  const paragraphs = content.paragraphs
    .map((text) => `<p style="margin:0 0 16px;line-height:1.5">${escapeHtml(text)}</p>`)
    .join('');
  const href = content.action ? safeHref(content.action.url) : '#';
  const hint =
    href === '#'
      ? ''
      : `<p style="margin:0 0 16px;font-size:12px;color:#555555">Si el botón no funciona, copia este enlace en tu navegador: ${href}</p>`;
  const button = content.action
    ? `<p style="margin:24px 0"><a href="${href}" style="background:${BRAND_COLOR};color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;display:inline-block">${escapeHtml(content.action.label)}</a></p>${hint}`
    : '';
  const html =
    `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#222222">` +
    `<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden">` +
    `<div style="background:${BRAND_COLOR};color:#ffffff;padding:16px 24px;font-size:18px;font-weight:bold">NexoEdu</div>` +
    `<div style="padding:24px"><h1 style="margin:0 0 16px;font-size:20px;color:${BRAND_COLOR}">${escapeHtml(content.heading)}</h1>` +
    `${paragraphs}${button}</div>` +
    `<div style="padding:16px 24px;font-size:12px;color:#777777;border-top:1px solid #eeeeee">Secretaría de Educación de Barranquilla. Este correo es automático, no lo respondas.</div>` +
    `</div></body></html>`;

  const textUrl =
    content.action && /^https?:\/\//i.test(content.action.url.trim())
      ? content.action.url.trim()
      : '';
  const text = [
    content.heading,
    ...content.paragraphs,
    content.action ? `${content.action.label}: ${textUrl}` : '',
  ]
    .filter((part) => part !== '')
    .join('\n\n');
  return { subject: content.subject, html, text };
}
