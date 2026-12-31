import {
  OccupationStatus,
  type CampaignDataUpdate,
  type CampaignFieldToUpdate,
  type StudentDetail,
} from '@nexoedu/shared';
import { z } from 'zod';
import { OCCUPATION_PAIRS, occupationPairs } from '@/features/students/occupation.rules';

/** Valores del formulario; los selects vacíos y las fechas sin llenar van como texto vacío. */
export interface CampaignDataForm {
  email: string;
  phone: string;
  address: string;
  localityId: string;
  neighborhoodId: string;
  occupationStatus: OccupationStatus | '';
  studyPlace: string;
  studySince: string;
  workPlace: string;
  workSince: string;
}

/** Texto de cada situación ocupacional, en primera persona como el diseño. */
export const OCCUPATION_OPTIONS: { value: OccupationStatus; label: string }[] = [
  { value: OccupationStatus.STUDYING, label: 'Estudio' },
  { value: OccupationStatus.WORKING, label: 'Trabajo' },
  { value: OccupationStatus.BOTH, label: 'Estudio y trabajo' },
  { value: OccupationStatus.NEITHER, label: 'Ninguna' },
];

// Los dos `occupation...` viejos siguen llegando en campañas que ya existían.
const OCCUPATION_FIELDS: CampaignFieldToUpdate[] = [
  'occupationStatus',
  'occupationPlace',
  'occupationSince',
  ...OCCUPATION_PAIRS.flatMap(({ place, since }) => [place, since]),
];

/** Si pide solo ocupación, el aviso del formulario cambia. */
export function asksOnlyOccupation(fields: CampaignFieldToUpdate[]): boolean {
  return fields.length > 0 && fields.every((field) => OCCUPATION_FIELDS.includes(field));
}

/** Llena el formulario con lo que ya tenemos del estudiante. */
export function toCampaignDataForm(student: StudentDetail): CampaignDataForm {
  return {
    email: student.email,
    phone: student.phone ?? '',
    address: student.address ?? '',
    localityId: String(student.localityId),
    neighborhoodId: String(student.neighborhoodId),
    // Lo que ya reportó aparece lleno, para que solo corrija lo que cambió.
    occupationStatus: student.occupationStatus ?? '',
    studyPlace: student.studyPlace ?? '',
    studySince: student.studySince ?? '',
    workPlace: student.workPlace ?? '',
    workSince: student.workSince ?? '',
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
      studyPlace: z.string().trim(),
      studySince: z.string(),
      workPlace: z.string().trim(),
      workSince: z.string(),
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
      // Cada pareja se pide solo si la situación elegida la incluye.
      for (const { place, since, placeLabel } of occupationPairs(values.occupationStatus)) {
        if (asks(place)) {
          if (!values[place]) fail(place, `Escribe ${placeLabel.toLowerCase()}.`);
          else if (values[place].length > 150) fail(place, 'Máximo 150 caracteres.');
        }
        if (asks(since)) {
          if (!values[since]) fail(since, 'Elige la fecha de inicio.');
          else if (values[since] > today) fail(since, 'La fecha no puede ser futura.');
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
  const all: CampaignDataUpdate = {
    email: values.email,
    phone: values.phone || null,
    address: values.address || null,
    localityId: Number(values.localityId),
    neighborhoodId: Number(values.neighborhoodId),
    occupationStatus: values.occupationStatus || null,
    studyPlace: null,
    studySince: null,
    workPlace: null,
    workSince: null,
  };
  // La pareja que no corresponde a la situación se queda en `null`.
  for (const { place, since } of occupationPairs(values.occupationStatus)) {
    all[place] = values[place];
    all[since] = values[since];
  }
  // Los campos viejos de un solo lugar y fecha no se mandan: con los nuevos sobran.
  return Object.fromEntries(
    fields.filter((field) => field in all).map((field) => [field, all[field as keyof typeof all]]),
  );
}
