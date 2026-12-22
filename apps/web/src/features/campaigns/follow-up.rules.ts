import {
  EnrollmentStatus,
  FollowUpState,
  type CampaignFollowUp,
  type CampaignFollowUpStudent,
} from '@nexoedu/shared';
import { DEFAULT_PAGE_SIZE, parsePageSize } from '@/components/ui/data-table.rules';
import { formatBogotaDate } from '@/lib/dates';

/** Botones del filtro. "Faltan" incluye a los inscritos que no han actualizado. */
export const FOLLOW_UP_FILTERS: { value: FollowUpState | ''; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: FollowUpState.MISSING, label: 'Faltan' },
  { value: FollowUpState.ENROLLED, label: 'Inscritos' },
  { value: FollowUpState.UPDATED, label: 'Actualizaron' },
];

/** Filtro y página de la tabla, tal como viven en la URL. */
export interface FollowUpFilters {
  state: FollowUpState | '';
  page: number;
  pageSize: number;
}

/** La primera página sin filtro: con la que abre el detalle. */
export const INITIAL_FOLLOW_UP: FollowUpFilters = {
  state: '',
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
};

/** Lee el filtro y la página de la URL; lo que no sea válido se ignora. */
export function parseFollowUpFilters(params: URLSearchParams): FollowUpFilters {
  const page = Number(params.get('page'));
  const state = FOLLOW_UP_FILTERS.find(({ value }) => value === params.get('state'));
  return {
    state: state?.value ?? '',
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: parsePageSize(params),
  };
}

/** Texto y color del estado de cada estudiante en la campaña. */
export function enrollmentView(status: EnrollmentStatus | null) {
  if (status === EnrollmentStatus.UPDATED) return { label: 'Actualizó', badge: 'green' } as const;
  if (status === EnrollmentStatus.ENROLLED) return { label: 'Inscrito', badge: 'yellow' } as const;
  return { label: 'Faltante', badge: 'red' } as const;
}

/** Cuándo actualizó en esta campaña, o "Sin actualizar". */
export function updatedOnLabel(student: CampaignFollowUpStudent): string {
  // `enrollmentUpdatedAt` también tiene fecha al inscribirse; solo vale si ya actualizó.
  return student.enrollmentStatus === EnrollmentStatus.UPDATED && student.enrollmentUpdatedAt
    ? formatBogotaDate(student.enrollmentUpdatedAt)
    : 'Sin actualizar';
}

/** Una parte de la dona de avance. */
export interface ProgressPart {
  key: 'updated' | 'enrolled' | 'none';
  label: string;
  count: number;
  /** De 0 a 1, sobre los elegibles. */
  ratio: number;
}

/**
 * Parte los elegibles en tres grupos que no se cruzan. La API cuenta en
 * `missing` a los inscritos sin actualizar, así que aquí se separan.
 */
export function progressParts({
  eligible,
  enrolled,
  updated,
  missing,
}: Pick<CampaignFollowUp, 'eligible' | 'enrolled' | 'updated' | 'missing'>): ProgressPart[] {
  const ratio = (count: number) => (eligible > 0 ? count / eligible : 0);
  const none = Math.max(0, missing - enrolled);
  return [
    { key: 'updated', label: 'Actualizaron', count: updated, ratio: ratio(updated) },
    { key: 'enrolled', label: 'Inscritos sin actualizar', count: enrolled, ratio: ratio(enrolled) },
    { key: 'none', label: 'Sin inscribirse', count: none, ratio: ratio(none) },
  ];
}

/** 0,58 → "58 %". */
export function percentLabel(ratio: number): string {
  return `${Math.round(ratio * 100)} %`;
}
