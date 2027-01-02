import type { RenderedMail } from '../mail.types';
import { buildMail } from './layout';

/** Datos que reciben las plantillas: texto plano; las que faltan quedan vacías. */
export type TemplateData = Record<string, string>;

/** Lee un dato de la plantilla; si no viene, devuelve vacío (nunca "undefined"). */
function value(data: TemplateData, key: string): string {
  return data[key] ?? '';
}

/**
 * Invitación al administrador de un colegio nuevo.
 * Datos: `schoolName`, `activationUrl`.
 */
export function adminInvitation(data: TemplateData): RenderedMail {
  const school = value(data, 'schoolName');
  return buildMail({
    subject: `Activa tu cuenta de administrador en NexoEdu`,
    heading: 'Bienvenido a NexoEdu',
    paragraphs: [
      `Te invitaron a administrar ${school} en NexoEdu, la plataforma de la Secretaría de Educación de Barranquilla para mantener actualizados los datos de estudiantes y egresados.`,
      'Para entrar, crea tu contraseña desde el siguiente enlace. El enlace vence en pocos días y solo se puede usar una vez.',
    ],
    action: { label: 'Activar mi cuenta', url: value(data, 'activationUrl') },
  });
}

/**
 * Invitación a un estudiante para activar su cuenta.
 * Datos: `schoolName`, `activationUrl`.
 */
export function studentInvitation(data: TemplateData): RenderedMail {
  const school = value(data, 'schoolName');
  return buildMail({
    subject: `Activa tu cuenta de estudiante en NexoEdu`,
    heading: 'Activa tu cuenta',
    paragraphs: [
      `${school} te creó una cuenta en NexoEdu para que mantengas tus datos al día.`,
      'Crea tu contraseña desde el siguiente enlace. El enlace vence en pocos días y solo se puede usar una vez.',
    ],
    action: { label: 'Activar mi cuenta', url: value(data, 'activationUrl') },
  });
}

/**
 * Recuperación de contraseña.
 * Datos: `resetUrl`.
 */
export function passwordReset(data: TemplateData): RenderedMail {
  return buildMail({
    subject: 'Restablece tu contraseña de NexoEdu',
    heading: 'Restablece tu contraseña',
    paragraphs: [
      'Recibimos una solicitud para cambiar tu contraseña. Si fuiste tú, usa el siguiente enlace.',
      'Si no la pediste, ignora este correo: tu contraseña no cambia.',
    ],
    action: { label: 'Crear nueva contraseña', url: value(data, 'resetUrl') },
  });
}

/**
 * Confirmación de que el estudiante actualizó sus datos en una campaña.
 * Datos: `campaignTitle`, `schoolName`, `emailMessage` (texto plano) y `nextStage`
 * (nombre de la etapa que sigue; vacío si la campaña no usa etapas o ya va en la última).
 */
export function campaignConfirmation(data: TemplateData): RenderedMail {
  const title = value(data, 'campaignTitle');
  const nextStage = value(data, 'nextStage');
  return buildMail({
    subject: `Recibimos tus datos: ${title.replace(/[\r\n]+/g, ' ')}`,
    heading: 'Gracias por actualizar tus datos',
    paragraphs: [
      `Registramos tu respuesta en la campaña "${title}" de ${value(data, 'schoolName')}.`,
      ...value(data, 'emailMessage').split(/\r?\n/).filter(Boolean),
      nextStage
        ? `Después sigue la etapa "${nextStage}". Te avisaremos, y en Mis inscripciones puedes ver en qué va la campaña.`
        : 'No tienes que hacer nada más.',
    ],
  });
}

/**
 * Una campaña en la que el estudiante está inscrito pasó de etapa (HU-113).
 * Datos: `campaignTitle`, `stageName`, `stageMessage` (texto plano), `campaignUrl`.
 */
export function campaignStage(data: TemplateData): RenderedMail {
  const title = value(data, 'campaignTitle');
  return buildMail({
    subject: `Novedad de tu inscripción: ${title}`.replace(/[\r\n]+/g, ' '),
    heading: value(data, 'stageName') || 'Novedad de tu inscripción',
    paragraphs: [
      `La campaña "${title}" pasó a una nueva etapa.`,
      ...value(data, 'stageMessage').split(/\r?\n/).filter(Boolean),
    ],
    action: { label: 'Ver en qué va', url: value(data, 'campaignUrl') },
  });
}

/**
 * Recordatorio de una campaña que todavía no ha respondido el estudiante.
 * Datos: `campaignTitle`, `schoolName`, `campaignUrl`, `endsAt` (texto ya formateado).
 * Sin `campaignTitle` es el aviso semanal a quien solo tiene los datos viejos (HU-51).
 */
export function campaignReminder(data: TemplateData): RenderedMail {
  const title = value(data, 'campaignTitle');
  const endsAt = value(data, 'endsAt');
  if (!title) {
    return buildMail({
      subject: 'Actualiza tus datos en NexoEdu',
      heading: 'Revisa tus datos',
      paragraphs: [
        `Hace tiempo que no actualizas tu información en ${value(data, 'schoolName')}. Entra y confirma que siga al día.`,
      ],
      action: { label: 'Revisar mis datos', url: value(data, 'campaignUrl') },
    });
  }
  return buildMail({
    subject: `Recordatorio: ${title}`,
    heading: 'Aún puedes actualizar tus datos',
    paragraphs: [
      `${value(data, 'schoolName')} tiene abierta la campaña "${title}" y todavía no has respondido.`,
      endsAt ? `La campaña cierra el ${endsAt}.` : 'Responde cuanto antes.',
    ],
    action: { label: 'Actualizar mis datos', url: value(data, 'campaignUrl') },
  });
}

/**
 * El colegio no aceptó la solicitud de traslado o retiro.
 * Datos: `schoolName`, `decisionNote` (texto plano), `requestsUrl`.
 */
export function exitRequestRejected(data: TemplateData): RenderedMail {
  return buildMail({
    subject: 'Tu solicitud de traslado o retiro no fue aceptada',
    heading: 'Tu solicitud no fue aceptada',
    paragraphs: [
      `${value(data, 'schoolName')} revisó tu solicitud y respondió:`,
      ...value(data, 'decisionNote').split(/\r?\n/).filter(Boolean),
      'Sigues activo en tu institución. Cuando tengas todo listo, puedes enviar otra solicitud.',
    ],
    action: { label: 'Ver mis trámites', url: value(data, 'requestsUrl') },
  });
}

/**
 * El estudiante quedó retirado de su colegio, por traslado o por retiro.
 * Datos: `schoolName`.
 */
export function studentWithdrawn(data: TemplateData): RenderedMail {
  return buildMail({
    subject: 'Quedaste retirado de tu institución en NexoEdu',
    heading: 'Tu retiro quedó registrado',
    paragraphs: [
      `${value(data, 'schoolName')} registró tu retiro. Por ahora no podrás entrar a NexoEdu.`,
      'Cuando tu próxima institución te matricule con tu documento, volverás a entrar con la misma cuenta.',
      'Si no esperabas este cambio, comunícate con tu institución.',
    ],
  });
}

/**
 * Un colegio matriculó a un estudiante que ya tenía su cuenta activa.
 * Datos: `schoolName`, `loginUrl`.
 */
export function studentReenrolled(data: TemplateData): RenderedMail {
  const school = value(data, 'schoolName');
  return buildMail({
    subject: 'Ya estás matriculado en NexoEdu',
    heading: 'Ya puedes volver a entrar',
    paragraphs: [
      `${school} te matriculó en NexoEdu.`,
      'Entra con el mismo correo y la misma contraseña de siempre.',
    ],
    action: { label: 'Entrar a NexoEdu', url: value(data, 'loginUrl') },
  });
}

/**
 * Alerta de seguridad para el equipo (por ejemplo, muchos intentos fallidos).
 * Datos: `eventType`, `detail`.
 */
export function securityAlert(data: TemplateData): RenderedMail {
  const eventType = value(data, 'eventType');
  return buildMail({
    subject: `Alerta de seguridad: ${eventType}`,
    heading: 'Alerta de seguridad en NexoEdu',
    paragraphs: [`Se detectó un evento de tipo ${eventType}.`, value(data, 'detail')].filter(
      (text) => text !== '',
    ),
  });
}
