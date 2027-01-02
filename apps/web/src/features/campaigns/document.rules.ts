import {
  CAMPAIGN_DOCUMENT_MAX_MB,
  CAMPAIGN_DOCUMENT_NAME_MAX_LENGTH,
  CAMPAIGN_DOCUMENT_TEXT_MAX_LENGTH,
  CampaignDocumentStatus,
  type CampaignDocument,
} from '@nexoedu/shared';
import { z } from 'zod';

/** El documento en el formulario de la campaña. Lo que va vacío es texto vacío. */
export interface DocumentFormValue {
  /** `false` = la campaña no lleva documento. */
  enabled: boolean;
  /** `true` si la campaña ya tiene un PDF guardado. */
  stored: boolean;
  /** PDF recién elegido. */
  file: File | null;
  name: string;
  instructions: string;
  mustReturn: boolean;
  /** `YYYY-MM-DD`. */
  dueDate: string;
}

/** Sin documento, que es como empieza una campaña. */
export const EMPTY_DOCUMENT: DocumentFormValue = {
  enabled: false,
  stored: false,
  file: null,
  name: '',
  instructions: '',
  mustReturn: true,
  dueDate: '',
};

const PDF = 'application/pdf';
/** Lo que puede subir el estudiante. */
export const SUBMISSION_ACCEPT = `${PDF},image/jpeg,image/png,image/webp`;
/** Lo que sube la institución. */
export const DOCUMENT_ACCEPT = PDF;

/**
 * Revisa el archivo antes de subirlo, para avisar rápido. La API vuelve a mirar
 * el contenido real.
 *
 * @param accept {@link DOCUMENT_ACCEPT} o {@link SUBMISSION_ACCEPT}.
 * @returns El error para mostrar, o `null` si sirve.
 */
export function documentFileError(file: File, accept: string): string | null {
  if (!accept.split(',').includes(file.type)) {
    return accept === PDF
      ? 'El documento debe ser un PDF.'
      : 'Sube un PDF o una foto en JPG, PNG o WebP.';
  }
  if (file.size > CAMPAIGN_DOCUMENT_MAX_MB * 1024 * 1024) {
    return `El archivo no puede pesar más de ${CAMPAIGN_DOCUMENT_MAX_MB} MB.`;
  }
  return null;
}

/** Validación del documento. Si no está activado, no se revisa nada. */
export const documentFormSchema: z.ZodType<DocumentFormValue, DocumentFormValue> = z
  .object({
    enabled: z.boolean(),
    stored: z.boolean(),
    file: z.custom<File | null>(),
    name: z.string().trim(),
    instructions: z.string().trim(),
    mustReturn: z.boolean(),
    dueDate: z.string(),
  })
  .superRefine((value, context) => {
    if (!value.enabled) return;
    const fail = (path: keyof DocumentFormValue, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message });
    if (!value.name) fail('name', 'Escribe el nombre del documento.');
    if (value.name.length > CAMPAIGN_DOCUMENT_NAME_MAX_LENGTH) {
      fail('name', `El nombre no puede pasar de ${CAMPAIGN_DOCUMENT_NAME_MAX_LENGTH} caracteres.`);
    }
    if (value.instructions.length > CAMPAIGN_DOCUMENT_TEXT_MAX_LENGTH) {
      fail(
        'instructions',
        `Las indicaciones no pueden pasar de ${CAMPAIGN_DOCUMENT_TEXT_MAX_LENGTH} caracteres.`,
      );
    }
    if (!value.file && !value.stored) fail('file', 'Elige el PDF.');
  });

/** Pasa el documento guardado al formulario. */
export function toDocumentForm(document: CampaignDocument | null): DocumentFormValue {
  if (!document) return EMPTY_DOCUMENT;
  return { ...document, dueDate: document.dueDate ?? '', enabled: true, stored: true, file: null };
}

/** `true` si hay algo que mandar: un archivo nuevo, un dato distinto o quitarlo. */
export function documentChanged(before: CampaignDocument | null, form: DocumentFormValue): boolean {
  if (!form.enabled) return before !== null;
  return (
    !before ||
    form.file !== null ||
    form.name !== before.name ||
    form.instructions !== before.instructions ||
    form.mustReturn !== before.mustReturn ||
    form.dueDate !== (before.dueDate ?? '')
  );
}

/** Texto y color de cada estado. `null` es que no lo ha enviado. */
export function documentStatusView(status: CampaignDocumentStatus | null) {
  switch (status) {
    case CampaignDocumentStatus.IN_REVIEW:
      return { label: 'En revisión', badge: 'blue' } as const;
    case CampaignDocumentStatus.APPROVED:
      return { label: 'Aprobado', badge: 'green' } as const;
    case CampaignDocumentStatus.RETURNED:
      return { label: 'Devuelto', badge: 'red' } as const;
    default:
      return { label: 'Pendiente', badge: 'yellow' } as const;
  }
}
