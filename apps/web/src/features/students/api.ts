import type {
  ChangeHistoryItem,
  GraduateStudentsRequest,
  GraduateStudentsResponse,
  CreateStudentRequest,
  ListStudentsQuery,
  OccupationRequest,
  PageResult,
  StudentDetail,
  StudentHistoryQuery,
  StudentListItem,
  UpdateStudentAcademicRequest,
  UpdateStudentPersonalRequest,
} from '@nexoedu/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import { toStudentListQuery } from './students.rules';

/**
 * Crea un estudiante en el colegio de la sesión (`POST /students`).
 *
 * @throws {ApiError} 400 si faltan datos; 409 si el documento o el correo ya existen.
 */
export async function createStudent(request: CreateStudentRequest): Promise<StudentDetail> {
  return apiFetch<StudentDetail>('/students', { method: 'POST', json: request });
}

/** Hook del alta. Deja el detalle en caché y refresca la lista. */
export function useCreateStudent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createStudent,
    onSuccess: async (student) => {
      queryClient.setQueryData(['students', 'detail', student.id], student);
      await queryClient.invalidateQueries({ queryKey: ['students', 'list'] });
    },
  });
}

/** Trae una página de la lista de estudiantes (`GET /students`). */
export async function fetchStudents(
  params: ListStudentsQuery,
): Promise<PageResult<StudentListItem>> {
  return apiFetch<PageResult<StudentListItem>>(`/students?${toStudentListQuery(params)}`);
}

/** Hook de la lista. Mientras llega la página nueva deja ver la anterior. */
export function useStudents(params: ListStudentsQuery) {
  return useQuery({
    queryKey: ['students', 'list', params],
    queryFn: () => fetchStudents(params),
    placeholderData: keepPreviousData,
  });
}

/**
 * Reenvía la invitación de activación (`POST /students/:id/resend-invitation`).
 *
 * @throws {ApiError} 410 si la cuenta ya está activada.
 */
export async function resendInvitation(studentId: string): Promise<void> {
  await apiFetch<void>(`/students/${encodeURIComponent(studentId)}/resend-invitation`, {
    method: 'POST',
  });
}

/** Hook del reenvío. Refresca la lista aunque falle: la cuenta pudo activarse ya. */
export function useResendInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: resendInvitation,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['students', 'list'] }),
  });
}

/** Trae el detalle de un estudiante del colegio (`GET /students/:id`). */
export async function fetchStudent(id: string): Promise<StudentDetail> {
  return apiFetch<StudentDetail>(`/students/${encodeURIComponent(id)}`);
}

/** Hook del detalle. No hace la petición si no hay id. */
export function useStudent(id: string) {
  return useQuery({
    queryKey: ['students', 'detail', id],
    queryFn: () => fetchStudent(id),
    enabled: id.length > 0,
  });
}

/**
 * Hook del historial de cambios (`GET /students/:id/history`), del más reciente al
 * más antiguo. Mientras llega la página nueva deja ver la anterior.
 */
export function useStudentHistory(id: string, { page, pageSize }: StudentHistoryQuery) {
  return useQuery({
    queryKey: ['students', 'history', id, page, pageSize],
    queryFn: () =>
      apiFetch<PageResult<ChangeHistoryItem>>(
        `/students/${encodeURIComponent(id)}/history?page=${page}&pageSize=${pageSize}`,
      ),
    placeholderData: keepPreviousData,
  });
}

/** Hook para cambiar los datos académicos (`PATCH /students/:id`). */
export function useUpdateStudent(id: string) {
  const refresh = useRefreshStudent(id);
  return useMutation({
    mutationFn: (changes: UpdateStudentAcademicRequest) =>
      apiFetch<StudentDetail>(`/students/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        json: changes,
      }),
    onSuccess: refresh,
  });
}

/**
 * Hook para corregir los datos personales (`PATCH /students/:id/personal-data`).
 *
 * @throws {ApiError} 400 con el error de cada campo; 409 si el documento o el correo
 *   son de otra persona.
 */
export function useUpdatePersonalData(id: string) {
  const refresh = useRefreshStudent(id);
  return useMutation({
    mutationFn: (changes: UpdateStudentPersonalRequest) =>
      apiFetch<StudentDetail>(`/students/${encodeURIComponent(id)}/personal-data`, {
        method: 'PATCH',
        json: changes,
      }),
    onSuccess: refresh,
  });
}

/** Deja en caché la ficha que devolvió la API y vuelve a pedir la lista y el historial. */
function useRefreshStudent(id: string) {
  const queryClient = useQueryClient();
  return async (student: StudentDetail) => {
    queryClient.setQueryData(['students', 'detail', id], student);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['students', 'list'] }),
      queryClient.invalidateQueries({ queryKey: ['students', 'history', id] }),
    ]);
  };
}

/**
 * Gradúa estudiantes (`POST /students/graduate`). Los que no cumplen no fallan:
 * vuelven en `skipped` con el motivo.
 */
export function useGraduateStudents() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (studentIds: string[]) =>
      apiFetch<GraduateStudentsResponse>('/students/graduate', {
        method: 'POST',
        json: { studentIds } satisfies GraduateStudentsRequest,
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['students'] }),
        // Al graduarse dejan de ser elegibles, por ejemplo en la campaña Graduados.
        queryClient.invalidateQueries({ queryKey: ['campaigns'] }),
      ]),
  });
}

/** Hook con los datos del propio estudiante (`GET /me/student`). */
export function useMyStudent() {
  return useQuery({
    queryKey: ['students', 'me'],
    queryFn: () => apiFetch<StudentDetail>('/me/student'),
  });
}

/**
 * Guarda la ocupación del egresado (`PUT /me/student/occupation`). La respuesta es el
 * perfil completo, así que queda en caché y la vigencia se actualiza sola.
 *
 * @throws {ApiError} 400 con el error de cada campo; 403 si ya no es egresado.
 */
export function useUpdateOccupation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (occupation: OccupationRequest) =>
      apiFetch<StudentDetail>('/me/student/occupation', { method: 'PUT', json: occupation }),
    onSuccess: (student) => queryClient.setQueryData(['students', 'me'], student),
  });
}
