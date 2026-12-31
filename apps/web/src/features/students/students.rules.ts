import {
  StudentStatus,
  type CatalogItem,
  type CreateStudentRequest,
  type FreshnessLight,
  type ListStudentsQuery,
  type StudentDetail,
  type UpdateStudentAcademicRequest,
  type UpdateStudentPersonalRequest,
} from '@nexoedu/shared';
import { parsePageSize } from '@/components/ui/data-table.rules';
import { formatBogotaDate } from '@/lib/dates';

const bogotaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Único grado en el que se puede marcar "Por graduarse". */
export const GRADUATION_GRADE = '11';

/**
 * Edad cumplida según la fecha de Bogotá, igual que la calcula la API.
 *
 * @param birthDate Fecha de nacimiento en formato YYYY-MM-DD.
 * @param now Instante que se toma como "hoy".
 */
export function ageInYears(birthDate: string, now: Date): number {
  const today = bogotaDate.format(now);
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

/**
 * Saca los errores por campo de un error de la API (`details: [{ field, message }]`).
 *
 * @param details Lo que venga en `ApiError.details`; si no tiene esa forma, se ignora.
 */
export function fieldErrorsFrom(details: unknown): { field: string; message: string }[] {
  if (!Array.isArray(details)) return [];
  return details.filter(
    (item): item is { field: string; message: string } =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as { field?: unknown }).field === 'string' &&
      typeof (item as { message?: unknown }).message === 'string',
  );
}

export const STUDENTS_PAGE_SIZE = 20;

/** Texto y color de cada estado del estudiante. */
export const STUDENT_STATUS_VIEW = {
  ACTIVE: { label: 'Activo', badge: 'blue' },
  ALUMNI: { label: 'Egresado', badge: 'secondary' },
  INACTIVE: { label: 'Inactivo', badge: 'outline' },
} as const;

/** Nombre de cada color del semáforo, el mismo que muestra `FreshnessChip`. */
export const FRESHNESS_LABELS: Record<FreshnessLight, string> = {
  GREEN: 'Actualizado',
  YELLOW: 'Por actualizar',
  RED: 'Desactualizado',
};

/**
 * Lee los filtros de la lista desde la URL; lo que no sea válido se ignora.
 *
 * @param search Parámetros de la URL.
 */
export function parseStudentListParams(search: URLSearchParams): ListStudentsQuery {
  const page = Number(search.get('page'));
  const params: ListStudentsQuery = {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: parsePageSize(search),
  };

  const text = search.get('search')?.trim();
  if (text) params.search = text;

  const grade = search.get('grade');
  if (grade) params.grade = grade;

  const status = search.get('status');
  if (status && status in StudentStatus) params.status = status as StudentStatus;

  const freshness = search.get('freshness');
  if (freshness && freshness in FRESHNESS_LABELS) params.freshness = freshness as FreshnessLight;

  return params;
}

/** Query string de `GET /students`, solo con los filtros que tienen valor. */
export function toStudentListQuery(params: ListStudentsQuery): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return query.toString();
}

/**
 * Nombre de un código de catálogo. Si el catálogo aún no llega o no lo tiene,
 * se muestra el código para no dejar el dato en blanco.
 */
export function catalogName(items: CatalogItem[] | undefined, code: string): string {
  return items?.find((item) => item.code === code)?.name ?? code;
}

/** Fecha `YYYY-MM-DD` o instante ISO como `dd/mm/aaaa` (los instantes, en Bogotá). */
export function formatDate(value: string): string {
  // Una fecha sin hora no se pasa por zonas: en Bogotá se correría un día atrás.
  if (value.length > 10) return formatBogotaDate(value);
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

/** Días de calendario de Bogotá entre una actualización y hoy. */
export function daysSince(iso: string, now: Date): number {
  const from = Date.parse(bogotaDate.format(new Date(iso)));
  const to = Date.parse(bogotaDate.format(now));
  return Math.max(0, Math.round((to - from) / (24 * 60 * 60 * 1000)));
}

/** Texto bajo el semáforo en la lista: hace cuánto se actualizó. */
export function updatedAgoLabel(dataUpdatedAt: string | null, now: Date): string {
  if (!dataUpdatedAt) return 'Nunca se ha actualizado';
  const days = daysSince(dataUpdatedAt, now);
  if (days === 0) return 'Actualizado hoy';
  return days === 1 ? 'Hace 1 día' : `Hace ${days} días`;
}

/** Lo que se edita en el diálogo de datos académicos. */
export interface AcademicFormValues {
  gradeCode: string;
  groupName: string;
  status: StudentStatus;
  readyToGraduate: boolean;
}

/** Valores con los que abre el diálogo. */
export function toAcademicForm(student: StudentDetail): AcademicFormValues {
  return {
    gradeCode: student.gradeCode,
    groupName: student.groupName ?? '',
    status: student.status,
    readyToGraduate: student.readyToGraduate,
  };
}

/**
 * Arma el cuerpo del `PATCH /students/:id` con solo lo que cambió.
 *
 * Fuera de grado 11 la marca "por graduarse" va en `false` en la misma petición,
 * porque la API responde 400 si queda puesta.
 *
 * @returns Los cambios, o `null` si no hay ninguno (la API rechaza `{}`).
 */
export function buildAcademicUpdate(
  student: StudentDetail,
  values: AcademicFormValues,
): UpdateStudentAcademicRequest | null {
  const changes: UpdateStudentAcademicRequest = {};
  if (values.gradeCode !== student.gradeCode) changes.gradeCode = values.gradeCode;

  const groupName = values.groupName.trim() || null;
  if (groupName !== student.groupName) changes.groupName = groupName;

  // Un egresado no cambia de estado desde aquí (eso es de HU-34).
  if (student.status !== StudentStatus.ALUMNI && values.status !== student.status) {
    changes.status = values.status;
  }

  const ready = values.gradeCode === GRADUATION_GRADE && values.readyToGraduate;
  if (ready !== student.readyToGraduate) changes.readyToGraduate = ready;

  return Object.keys(changes).length > 0 ? changes : null;
}

/** Lo que se edita en el diálogo de datos personales. */
export type PersonalFormValues = Omit<
  CreateStudentRequest,
  'gradeCode' | 'groupName' | 'readyToGraduate'
>;

/** Valores con los que abre el diálogo de datos personales. */
export function toPersonalForm(student: StudentDetail): PersonalFormValues {
  return {
    documentTypeCode: student.documentTypeCode,
    documentNumber: student.documentNumber,
    firstNames: student.firstNames,
    lastNames: student.lastNames,
    birthDate: student.birthDate,
    genderCode: student.genderCode,
    email: student.email,
    phone: student.phone,
    address: student.address,
    localityId: student.localityId,
    neighborhoodId: student.neighborhoodId,
  };
}

/**
 * Arma el cuerpo del `PATCH /students/:id/personal-data` con solo lo que cambió.
 *
 * @param values Valores ya validados por el formulario.
 * @returns Los cambios, o `null` si no hay ninguno (la API rechaza `{}`).
 */
export function buildPersonalUpdate(
  student: StudentDetail,
  values: PersonalFormValues,
): UpdateStudentPersonalRequest | null {
  const current = toPersonalForm(student);
  const changes = Object.entries(values).filter(
    ([field, value]) => value !== current[field as keyof PersonalFormValues],
  );
  return changes.length > 0 ? Object.fromEntries(changes) : null;
}
