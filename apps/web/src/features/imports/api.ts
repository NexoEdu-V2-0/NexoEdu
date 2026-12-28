import type {
  ImportBatchDetail,
  ImportBatchSummary,
  ListImportsQuery,
  PageResult,
  RetryImportInvitationsResponse,
} from '@nexoedu/shared';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { apiDownload, apiFetch } from '@/lib/api/client';
import { importRefetchInterval, toImportListQuery } from './imports.rules';

/**
 * Trae una página del historial de cargas (`GET /imports`).
 *
 * @param params Página, búsqueda, estado y orden.
 * @throws {ApiError} Si la API responde con un error.
 */
export async function fetchImports(
  params: ListImportsQuery,
): Promise<PageResult<ImportBatchSummary>> {
  return apiFetch<PageResult<ImportBatchSummary>>(`/imports?${toImportListQuery(params)}`);
}

/**
 * Trae un lote con sus errores por fila (`GET /imports/:id`).
 *
 * @param id Id del lote.
 * @throws {ApiError} 404 si el lote no es del colegio.
 */
export async function fetchImport(id: string): Promise<ImportBatchDetail> {
  return apiFetch<ImportBatchDetail>(`/imports/${encodeURIComponent(id)}`);
}

/**
 * Sube el archivo y espera su revisión (`POST /imports`). Un archivo con filas
 * malas **no** es error HTTP: llega 201 con el lote en `INVALID` y sus errores.
 *
 * @param file Archivo .xlsx o .csv.
 * @returns El lote revisado, o todavía en `VALIDATING` si la API lo revisa en segundo plano.
 * @throws {ApiError} 400/413 si el archivo ni se puede leer (plantilla distinta, muy grande…).
 */
export async function uploadImport(file: File): Promise<ImportBatchDetail> {
  const body = new FormData();
  body.append('file', file);
  return apiFetch<ImportBatchDetail>('/imports', { method: 'POST', body });
}

/**
 * Confirma un lote `VALID` y guarda los estudiantes (`POST /imports/:id/confirm`).
 *
 * @param id Id del lote.
 * @returns El lote ya `IMPORTED`, o en `IMPORTING` si se guarda en segundo plano.
 * @throws {ApiError} 409 `IMPORT_NOT_CONFIRMABLE` si el lote ya no está `VALID`.
 */
export async function confirmImport(id: string): Promise<ImportBatchSummary> {
  return apiFetch<ImportBatchSummary>(`/imports/${encodeURIComponent(id)}/confirm`, {
    method: 'POST',
  });
}

/**
 * Vuelve a intentar un lote `FAILED` o atascado (`POST /imports/:id/retry`).
 *
 * @param id Id del lote.
 * @throws {ApiError} 409 `IMPORT_NOT_RETRYABLE` si falló por un choque de datos o sigue en proceso.
 */
export async function retryImport(id: string): Promise<ImportBatchSummary> {
  return apiFetch<ImportBatchSummary>(`/imports/${encodeURIComponent(id)}/retry`, {
    method: 'POST',
  });
}

/**
 * Descarga la plantilla oficial (`GET /imports/template`).
 *
 * @param format `xlsx` (con listas desplegables) o `csv`.
 * @throws {ApiError} Si la API responde con un error.
 */
export function downloadTemplate(format: 'xlsx' | 'csv'): Promise<void> {
  return apiDownload(`/imports/template?format=${format}`, `plantilla-estudiantes.${format}`);
}

/**
 * Descarga los errores del lote en Excel (`GET /imports/:id/errors.xlsx`).
 *
 * @param id Id del lote.
 * @throws {ApiError} Si la API responde con un error.
 */
export function downloadImportErrors(id: string): Promise<void> {
  return apiDownload(`/imports/${encodeURIComponent(id)}/errors.xlsx`, 'errores.xlsx');
}

/**
 * Hook del historial. Mientras llega la página nueva deja ver la anterior, así
 * la tabla no parpadea al cambiar de página o de filtro.
 *
 * @param params Filtros; también forman la llave `['imports', 'list', params]`.
 */
export function useImports(params: ListImportsQuery) {
  return useQuery({
    queryKey: ['imports', 'list', params],
    queryFn: () => fetchImports(params),
    placeholderData: keepPreviousData,
  });
}

/**
 * Hook de un lote. Se refresca solo mientras la API lo revisa, lo guarda o
 * envía sus invitaciones.
 *
 * @param id Id del lote.
 */
export function useImport(id: string) {
  return useQuery({
    queryKey: ['imports', 'detail', id],
    queryFn: () => fetchImport(id),
    refetchInterval: (query) => importRefetchInterval(query.state.data),
  });
}

/**
 * Hook para subir un archivo. Deja el lote en caché para que el detalle abra
 * sin volver a pedirlo, y refresca el historial.
 */
export function useUploadImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: uploadImport,
    onSuccess: async (batch) => {
      queryClient.setQueryData(['imports', 'detail', batch.id], batch);
      await queryClient.invalidateQueries({ queryKey: ['imports', 'list'] });
    },
  });
}

/**
 * Pasa el resumen que devuelve confirmar o reintentar al lote en caché, sin
 * tocar sus errores. Así la pantalla cambia de estado en cuanto llega la
 * respuesta, sin esperar a que se vuelva a pedir el detalle.
 */
function mergeIntoDetail(queryClient: QueryClient, summary: ImportBatchSummary) {
  queryClient.setQueryData<ImportBatchDetail>(['imports', 'detail', summary.id], (current) =>
    current ? { ...current, ...summary } : current,
  );
}

/** Hook para confirmar un lote. Al terminar refresca el lote y el historial. */
export function useConfirmImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: confirmImport,
    onSuccess: (summary) => mergeIntoDetail(queryClient, summary),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['imports'] }),
  });
}

/** Hook para reintentar un lote que falló. Al terminar refresca el lote y el historial. */
export function useRetryImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: retryImport,
    onSuccess: (summary) => mergeIntoDetail(queryClient, summary),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['imports'] }),
  });
}

/**
 * Hook para reenviar las invitaciones fallidas de un lote
 * (`POST /imports/:id/invitations/retry`). Al terminar refresca los conteos.
 *
 * @param id Id del lote.
 * @returns La mutación; responde cuántas se volvieron a encolar (0 si no había).
 * @throws {ApiError} 409 `IMPORT_NOT_RETRYABLE` si el lote no está `IMPORTED`.
 */
export function useRetryInvitations(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<RetryImportInvitationsResponse>(
        `/imports/${encodeURIComponent(id)}/invitations/retry`,
        { method: 'POST' },
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['imports'] }),
  });
}
