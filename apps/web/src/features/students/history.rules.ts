import {
  ChangeSource,
  type CatalogsResponse,
  type ChangeHistoryAuthor,
  type OccupationStatus,
  type StudentStatus,
} from '@nexoedu/shared';
import { formatBogotaDate } from '@/lib/dates';
import { catalogName, formatDate, STUDENT_STATUS_VIEW } from './students.rules';

/** Nombre en español de cada campo que guarda la API en el historial. */
const FIELD_LABELS: Record<string, string> = {
  documentTypeCode: 'Tipo de documento',
  documentNumber: 'Número de documento',
  firstNames: 'Nombres',
  lastNames: 'Apellidos',
  birthDate: 'Fecha de nacimiento',
  genderCode: 'Género',
  email: 'Correo',
  phone: 'Teléfono',
  address: 'Dirección',
  localityId: 'Localidad',
  neighborhoodId: 'Barrio',
  gradeCode: 'Grado',
  groupName: 'Grupo',
  status: 'Estado',
  readyToGraduate: 'Por graduarse',
  graduatedAt: 'Graduado el',
  withdrawnAt: 'Retirado el',
  occupationStatus: 'Ocupación',
  // Los dos `occupation...` ya no existen, pero el historial guardado los sigue nombrando.
  occupationPlace: 'Dónde estudia o trabaja',
  occupationSince: 'Ocupación desde',
  studyPlace: 'Dónde estudia',
  studySince: 'Estudia desde',
  workPlace: 'Dónde trabaja',
  workSince: 'Trabaja desde',
};

const OCCUPATION_LABELS: Record<OccupationStatus, string> = {
  STUDYING: 'Estudia',
  WORKING: 'Trabaja',
  BOTH: 'Estudia y trabaja',
  NEITHER: 'Ninguna',
};

/** Texto y color del origen de un cambio. */
export const CHANGE_SOURCE_VIEW = {
  [ChangeSource.ADMIN_EDIT]: { label: 'Edición de la institución', badge: 'blue' },
  [ChangeSource.STUDENT_PROFILE]: { label: 'Perfil del estudiante', badge: 'green' },
  [ChangeSource.STUDENT_CAMPAIGN]: { label: 'Campaña', badge: 'green' },
  [ChangeSource.IMPORT]: { label: 'Carga masiva', badge: 'yellow' },
} as const;

/** Etiqueta de un campo; uno que no conocemos se muestra tal cual. */
export function historyFieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

/**
 * Pasa un valor del historial a lo que lee una persona: los códigos e ids con su
 * nombre del catálogo, las fechas como dd/mm/aaaa y los sí/no en español.
 *
 * @param value Texto guardado, o `null` si estaba vacío.
 * @returns El texto para mostrar, o `null` si no había dato.
 */
export function historyValue(
  field: string,
  value: string | null,
  catalogs: CatalogsResponse,
): string | null {
  if (value === null) return null;
  switch (field) {
    case 'documentTypeCode':
      return catalogName(catalogs.documentTypes, value);
    case 'genderCode':
      return catalogName(catalogs.genders, value);
    case 'gradeCode':
      return catalogName(catalogs.grades, value);
    case 'localityId':
      return nameById(catalogs.localities, value);
    case 'neighborhoodId':
      return nameById(catalogs.neighborhoods, value);
    case 'status':
      return STUDENT_STATUS_VIEW[value as StudentStatus]?.label ?? value;
    case 'occupationStatus':
      return OCCUPATION_LABELS[value as OccupationStatus] ?? value;
    case 'readyToGraduate':
      return value === 'true' ? 'Sí' : 'No';
    case 'birthDate':
    case 'graduatedAt':
    case 'occupationSince':
    case 'studySince':
    case 'workSince':
      return formatDate(value);
    // Trae la hora en UTC: se pasa al día de Bogotá.
    case 'withdrawnAt':
      return formatBogotaDate(value);
    default:
      return value;
  }
}

/**
 * Quién hizo el cambio. Solo el estudiante tiene nombre guardado, por eso con
 * nombre se rotula "Estudiante"; de los administradores se muestra el correo.
 */
export function historyAuthor(author: ChangeHistoryAuthor | null): {
  name: string;
  role: string | null;
} {
  if (!author) return { name: 'Sistema', role: null };
  if (author.displayName) return { name: author.displayName, role: 'Estudiante' };
  return { name: author.email, role: null };
}

/** Fecha y hora de Bogotá por separado: "22/12/2026" y "3:15 p. m.". */
export function historyDate(iso: string): { date: string; time: string } {
  const time = new Intl.DateTimeFormat('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'America/Bogota',
  }).format(new Date(iso));
  return { date: formatBogotaDate(iso), time };
}

function nameById(items: { id: number; name: string }[], id: string): string {
  return items.find((item) => String(item.id) === id)?.name ?? id;
}
