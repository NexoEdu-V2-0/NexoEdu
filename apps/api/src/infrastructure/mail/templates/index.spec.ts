import { describe, expect, it } from 'vitest';
import type { MailTemplate } from '../mail.types';
import { renderMail } from './index';

const script = '<script>alert(1)</script>';
const keys = [
  'schoolName',
  'activationUrl',
  'resetUrl',
  'campaignTitle',
  'emailMessage',
  'campaignUrl',
  'endsAt',
  'eventType',
  'detail',
  'decisionNote',
  'nextStage',
  'stageName',
  'stageMessage',
];
const templates: MailTemplate[] = [
  'ADMIN_INVITATION',
  'STUDENT_INVITATION',
  'PASSWORD_RESET',
  'CAMPAIGN_CONFIRMATION',
  'CAMPAIGN_REMINDER',
  'CAMPAIGN_STAGE',
  'SECURITY_ALERT',
  'EXIT_REQUEST_REJECTED',
  'STUDENT_WITHDRAWN',
  'STUDENT_REENROLLED',
];

describe('renderMail', () => {
  describe.each(templates)('%s', (template) => {
    it('no deja pasar etiquetas en ningún dato', () => {
      const data = Object.fromEntries(keys.map((key) => [key, `${script}${key}`]));
      const { html } = renderMail(template, data);
      expect(html).not.toContain('<script');
    });

    it('no pinta "undefined" cuando faltan datos', () => {
      const { subject, html, text } = renderMail(template, {});
      expect(`${subject}${html}${text}`).not.toContain('undefined');
    });

    it('trae asunto, HTML y texto', () => {
      const mail = renderMail(template, { schoolName: 'IED Prueba' });
      expect(mail.subject).not.toBe('');
      expect(mail.html).toContain('#142334');
      expect(mail.text).not.toBe('');
    });
  });

  it('cada campo de la plantilla aparece escapado por separado', () => {
    const cases: [MailTemplate, string][] = [
      ['ADMIN_INVITATION', 'schoolName'],
      ['STUDENT_INVITATION', 'schoolName'],
      ['CAMPAIGN_CONFIRMATION', 'campaignTitle'],
      ['CAMPAIGN_CONFIRMATION', 'schoolName'],
      ['CAMPAIGN_CONFIRMATION', 'emailMessage'],
      ['CAMPAIGN_CONFIRMATION', 'nextStage'],
      ['CAMPAIGN_STAGE', 'campaignTitle'],
      ['CAMPAIGN_STAGE', 'stageName'],
      ['CAMPAIGN_STAGE', 'stageMessage'],
      ['CAMPAIGN_REMINDER', 'campaignTitle'],
      ['CAMPAIGN_REMINDER', 'schoolName'],
      ['CAMPAIGN_REMINDER', 'endsAt'],
      ['SECURITY_ALERT', 'eventType'],
      ['SECURITY_ALERT', 'detail'],
      ['EXIT_REQUEST_REJECTED', 'schoolName'],
      ['EXIT_REQUEST_REJECTED', 'decisionNote'],
      ['STUDENT_WITHDRAWN', 'schoolName'],
      ['STUDENT_REENROLLED', 'schoolName'],
    ];
    for (const [template, key] of cases) {
      // Con título, para que el recordatorio pinte los datos de la campaña.
      const { html } = renderMail(template, { campaignTitle: 'Datos', [key]: script });
      expect(html, `${template}.${key}`).not.toContain('<script');
      expect(html, `${template}.${key}`).toContain('&lt;script&gt;');
    }
  });

  it('avisa de datos viejos cuando el recordatorio no trae campaña', () => {
    const { subject, text } = renderMail('CAMPAIGN_REMINDER', { schoolName: 'I.E.D. Ejemplo' });
    expect(subject).toBe('Actualiza tus datos en NexoEdu');
    expect(text).toContain('I.E.D. Ejemplo');
    expect(text).not.toContain('campaña');
  });

  it('conserva el mensaje en texto plano y deja el asunto en una línea', () => {
    const { subject, html, text } = renderMail('CAMPAIGN_CONFIRMATION', {
      campaignTitle: 'Datos\r\n2027',
      emailMessage: 'Gracias por participar.\nSigue en contacto.',
    });
    expect(subject).toBe('Recibimos tus datos: Datos 2027');
    expect(html).toMatch(/Gracias por participar\.<\/p><p[^>]*>Sigue en contacto\./);
    expect(text).toContain('Gracias por participar.\n\nSigue en contacto.');
  });

  it('cambia un enlace javascript: por # y escapa los http(s)', () => {
    const bad = renderMail('PASSWORD_RESET', { resetUrl: 'javascript:alert(1)' });
    expect(bad.html).toContain('href="#"');
    expect(bad.text).not.toContain('javascript:');

    const good = renderMail('ADMIN_INVITATION', {
      activationUrl: 'https://nexoedu.co/activate/a?x=1&y="2"',
    });
    expect(good.html).toContain('href="https://nexoedu.co/activate/a?x=1&amp;y=&quot;2&quot;"');
  });
});
