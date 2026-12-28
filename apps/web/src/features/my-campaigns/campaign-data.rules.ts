import {
  OccupationStatus,
  type CampaignDataUpdate,
  type CampaignFieldToUpdate,
  type StudentDetail,
} from '@nexoedu/shared';
import { z } from 'zod';

/** Valores del formulario; los selects vacíos y las fechas sin llenar van como texto vacío. */
export interface CampaignDataForm {
  email: string;
  phone: string;
  address: string;
  localityId: string;
  neighborhoodId: string;
  occupationStatus: OccupationStatus | '';
  occupationPlace: string;
  occupationSince: string;
}

/** Texto de cada situación ocupacional, en primera persona como el diseño. */
export const OCCUPATION_OPTIONS: { value: OccupationStatus; label: string }[] = [
  { value: OccupationStatus.STUDYING, label: 'Estudio' },
  { value: OccupationStatus.WORKING, label: 'Trabajo' },
  { value: OccupationStatus.BOTH, label: 'Estudio y trabajo' },
  { value: OccupationStatus.NEITHER, label: 'Ninguna' },
];

/** Si pide solo ocupación, el aviso del formulario cambia. */
export function asksOnlyOccupation(fields: CampaignFieldToUpdate[]): boolean {
  return fields.length > 0 && fields.every((field) => field.startsWith('occupation'));
}

/** Llena el formulario con lo que ya tenemos del estudiante. */
export function toCampaignDataForm(student: StudentDetail): CampaignDataForm {
  return {
    email: student.email,
    phone: student.phone ?? '',
    address: student.address ?? '',
    localityId: String(student.localityId),
    neighborhoodId: String(student.neighborhoodId),
    // GET /me/student no trae la ocupación, así que siempre empieza vacía.
    occupationStatus: '',
    occupationPlace: '',
    occupationSince: '',
  };
}

/**
 * Valida solo los campos que pide la campaña.
 *
 * @param fields Campos que pide la campaña.
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD`.
 */
export function campaignDataSchema(
  fields: CampaignFieldToUpdate[],
  today: string,
): z.ZodType<CampaignDataForm, CampaignDataForm> {
  const asks = (field: CampaignFieldToUpdate) => fields.includes(field);
  return z
    .object({
      email: z.string().trim(),
      phone: z.string().trim(),
      address: z.string().trim(),
      localityId: z.string(),
      neighborhoodId: z.string(),
      occupationStatus: z.custom<OccupationStatus | ''>(),
      occupationPlace: z.string().trim(),
      occupationSince: z.string(),
    })
    .superRefine((values, context) => {
      const fail = (path: keyof CampaignDataForm, message: string) =>
        context.addIssue({ code: 'custom', path: [path], message });

      if (asks('email') && !z.email().max(254).safeParse(values.email).success) {
        fail('email', 'Escribe un correo válido.');
      }
      if (asks('phone') && values.phone.length > 30) fail('phone', 'Máximo 30 caracteres.');
      if (asks('address') && values.address.length > 200) {
        fail('address', 'Máximo 200 caracteres.');
      }
      if (asks('localityId') && !values.localityId) fail('localityId', 'Elige tu localidad.');
      if (asks('neighborhoodId') && !values.neighborhoodId) {
        fail('neighborhoodId', 'Elige tu barrio.');
      }
      if (asks('occupationStatus') && !values.occupationStatus) {
        fail('occupationStatus', 'Elige una opción.');
      }
      // Si no estudia ni trabaja no hay lugar ni fecha que pedir.
      if (values.occupationStatus === OccupationStatus.NEITHER) return;
      if (asks('occupationPlace')) {
        if (!values.occupationPlace) fail('occupationPlace', 'Escribe dónde estudias o trabajas.');
        else if (values.occupationPlace.length > 150) {
          fail('occupationPlace', 'Máximo 150 caracteres.');
        }
      }
      if (asks('occupationSince')) {
        if (!values.occupationSince) fail('occupationSince', 'Elige la fecha de inicio.');
        else if (values.occupationSince > today) {
          fail('occupationSince', 'La fecha no puede ser futura.');
        }
      }
    });
}

/**
 * Cuerpo para la API, solo con los campos de la campaña: si va uno que no pide,
 * la API rechaza todo.
 */
export function toCampaignDataUpdate(
  values: CampaignDataForm,
  fields: CampaignFieldToUpdate[],
): CampaignDataUpdate {
  const neither = values.occupationStatus === OccupationStatus.NEITHER;
  // TODO(mejora 15): José pasa el diálogo a studyPlace/workPlace. Mientras, los nuevos quedan
  // sin valor y no viajan: con `null` la API dejaría de repartir los viejos.
  const all: CampaignDataUpdate = {
    email: values.email,
    phone: values.phone || null,
    address: values.address || null,
    localityId: Number(values.localityId),
    neighborhoodId: Number(values.neighborhoodId),
    occupationStatus: values.occupationStatus || null,
    occupationPlace: neither ? null : values.occupationPlace,
    occupationSince: neither ? null : values.occupationSince,
  };
  return Object.fromEntries(fields.map((field) => [field, all[field]]));
}
