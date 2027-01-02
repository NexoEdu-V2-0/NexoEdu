import type { MailTemplate, RenderedMail } from '../mail.types';
import {
  adminInvitation,
  campaignConfirmation,
  campaignReminder,
  campaignStage,
  exitRequestRejected,
  passwordReset,
  securityAlert,
  studentInvitation,
  studentReenrolled,
  studentWithdrawn,
  type TemplateData,
} from './mail-templates';

const renderers: Record<MailTemplate, (data: TemplateData) => RenderedMail> = {
  ADMIN_INVITATION: adminInvitation,
  STUDENT_INVITATION: studentInvitation,
  PASSWORD_RESET: passwordReset,
  CAMPAIGN_CONFIRMATION: campaignConfirmation,
  CAMPAIGN_REMINDER: campaignReminder,
  CAMPAIGN_STAGE: campaignStage,
  EXIT_REQUEST_REJECTED: exitRequestRejected,
  STUDENT_WITHDRAWN: studentWithdrawn,
  STUDENT_REENROLLED: studentReenrolled,
  SECURITY_ALERT: securityAlert,
};

/**
 * Convierte una plantilla y sus datos en asunto, HTML y texto plano.
 * @param template nombre de la plantilla.
 * @param data valores que pinta (sin escapar: la plantilla los escapa).
 */
export function renderMail(template: MailTemplate, data: Record<string, string>): RenderedMail {
  return renderers[template](data);
}
