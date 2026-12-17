import type { CreateStudentRequest, StudentDetail } from '@nexoedu/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';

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
