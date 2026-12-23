import {
  IMPORT_SORT_FIELDS,
  ImportFailureReason,
  ImportStatus,
  type ImportBatchSummary,
  type ImportRowError,
  type ListImportsQuery,
} from '@nexoedu/shared';
import { parsePageSize } from '@/components/ui/data-table.rules';

/**
 * Límites que la API aplica por defecto (`IMPORT_MAX_FILE_MB` e `IMPORT_MAX_ROWS`).
 * En el navegador solo sirven para avisar rápido: la API valida igual.
 */
export const IMPORT_MAX_FILE_MB = 5;
export const IMPORT_MAX_ROWS = 5000;

/** Extensiones que acepta la carga, en el formato de `accept` del input. */
export const IMPORT_ACCEPT = '.xlsx,.csv';

/** Cada cuánto refrescamos el lote mientras la API lo revisa o lo guarda (S3 · HU-39). */
export const IMPORT_REFETCH_MS = 2000;

/**
 * Cada cuánto se refrescan las invitaciones en espera. Más lento que el lote,
 * porque pueden quedarse hasta otro día por el límite diario de correos.
 */
export const INVITATIONS_REFETCH_MS = 10_000;

/** Etiqueta en español y color del badge de cada estado. */
export const IMPORT_STATUS_VIEW: Record<
  ImportStatus,
  { label: string; variant: 'blue' | 'green' | 'red' }
> = {
  VALIDATING: { label: 'Revisando', variant: 'blue' },
  INVALID: { label: 'Con errores', variant: 'red' },
  VALID: { label: 'Válida', variant: 'green' },
  IMPORTING: { label: 'Guardando', variant: 'blue' },
  IMPORTED: { label: 'Importada', variant: 'green' },
  FAILED: { label: 'Falló', variant: 'red' },
};

/** Opciones del orden en el celular, donde no hay encabezados de tabla que pulsar. */
export const IMPORT_SORT_OPTIONS: { value: string; label: string }[] = [
  { value: '-createdAt', label: 'Más recientes primero' },
  { value: 'createdAt', label: 'Más antiguas primero' },
  { value: 'fileName', label: 'Archivo (A a Z)' },
  { value: '-totalRows', label: 'Más filas primero' },
  { value: '-errorCount', label: 'Más errores primero' },
];

/** Resultado de revisar el archivo en el navegador antes de subirlo. */
export type ImportFileCheck =
  { ok: true; detail: string } | { ok: false; detail: string; message: string };

/**
 * Revisa extensión y tamaño del archivo antes de subirlo, para avisar sin
 * esperar a la API. No reemplaza la validación de la API (firma del archivo,
 * encabezados y filas).
 *
 * @param file Archivo elegido (solo se miran `name` y `size`).
 * @returns `ok` con el texto de apoyo ("212 KB · formato .xlsx válido") o el error para mostrar.
 */
export function validateImportFile(file: Pick<File, 'name' | 'size'>): ImportFileCheck {
  const size = formatFileSize(file.size);
  const extension = fileExtension(file.name);

  if (extension !== 'xlsx' && extension !== 'csv') {
    return {
      ok: false,
      detail: `${size} · formato no válido`,
      message:
        'Solo se aceptan archivos .xlsx o .csv. Descarga la plantilla y súbela sin cambiarle el formato.',
    };
  }
  if (file.size > IMPORT_MAX_FILE_MB * 1024 * 1024) {
    return {
      ok: false,
      detail: `${size} · demasiado grande`,
      message: `El archivo pesa ${size} y el máximo es ${IMPORT_MAX_FILE_MB} MB. Revisa que sea el correcto o divídelo en dos cargas.`,
    };
  }
  return { ok: true, detail: `${size} · formato .${extension} válido` };
}

/**
 * Tamaño legible en español: KB sin decimales por debajo de 1 MB y MB con uno.
 * Usa 1024, igual que el límite de la API.
 *
 * @param bytes Tamaño en bytes.
 * @returns Por ejemplo "212 KB" o "7,4 MB".
 */
export function formatFileSize(bytes: number): string {
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${Math.max(1, Math.round(kb))} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toLocaleString('es-CO', { maximumFractionDigits: 1 })} MB`;
}

/**
 * Cuántas filas distintas tienen al menos un error (una fila puede tener varios).
 *
 * @param errors Errores del lote.
 */
export function countRowsWithErrors(errors: ImportRowError[]): number {
  return new Set(errors.map((error) => error.rowNumber)).size;
}

/**
 * Elige singular o plural según la cantidad.
 *
 * @param count Cantidad.
 * @param singular Palabra en singular ("error").
 * @param plural Palabra en plural ("errores").
 * @returns Por ejemplo "1 error" o "4 errores".
 */
export function pluralize(count: number, singular: string, plural: string): string {
  return `${count.toLocaleString('es-CO')} ${count === 1 ? singular : plural}`;
}

/**
 * Fecha y hora en la zona de Bogotá con el formato del diseño (la API manda UTC).
 *
 * @param iso Fecha ISO 8601.
 * @param separator Lo que va entre la fecha y la hora (la tabla del historial usa un espacio).
 * @returns Por ejemplo "14/12/2026 · 10:21".
 */
export function formatBogotaDateTime(iso: string, separator = ' · '): string {
  const parts = bogotaParts(iso);
  return `${parts.day}/${parts.month}/${parts.year}${separator}${parts.hour}:${parts.minute}`;
}

/**
 * Solo la hora en la zona de Bogotá, para la línea de tiempo.
 *
 * @param iso Fecha ISO 8601.
 * @returns Por ejemplo "16:02".
 */
export function formatBogotaTime(iso: string): string {
  const parts = bogotaParts(iso);
  return `${parts.hour}:${parts.minute}`;
}

/**
 * Decide si el lote se debe refrescar solo. Mientras está revisándose,
 * guardándose o enviando invitaciones cambia sin que la persona haga nada.
 *
 * @param batch Lote actual, o `undefined` si aún no cargó.
 * @returns Milisegundos entre refrescos, o `false` para no refrescar.
 */
export function importRefetchInterval(
  batch: Pick<ImportBatchSummary, 'status' | 'invitationsPending'> | undefined,
): number | false {
  if (batch?.status === ImportStatus.VALIDATING || batch?.status === ImportStatus.IMPORTING) {
    return IMPORT_REFETCH_MS;
  }
  return batch?.invitationsPending ? INVITATIONS_REFETCH_MS : false;
}

/**
 * Arma los filtros del historial a partir de la URL. Lo que no tenga sentido
 * se ignora en vez de mandarlo a la API.
 *
 * @param search Parámetros de la URL actual.
 * @returns Filtros listos para `useImports`.
 */
export function parseImportListParams(search: URLSearchParams): ListImportsQuery {
  const page = Number(search.get('page'));
  const params: ListImportsQuery = {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: parsePageSize(search),
  };

  const text = search.get('search')?.trim();
  if (text) params.search = text;

  const status = search.get('status');
  if (status && Object.values<string>(ImportStatus).includes(status)) {
    params.status = status as ImportStatus;
  }

  const sort = search.get('sort');
  if (isImportSort(sort)) params.sort = sort;

  return params;
}

/**
 * Query string de `GET /imports` con solo los filtros que tienen valor.
 *
 * @param params Filtros del historial.
 * @returns Texto para poner después de `?`.
 */
export function toImportListQuery(params: ListImportsQuery): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return query.toString();
}

function isImportSort(value: string | null): value is NonNullable<ListImportsQuery['sort']> {
  if (!value) return false;
  const field = value.startsWith('-') ? value.slice(1) : value;
  return (IMPORT_SORT_FIELDS as readonly string[]).includes(field);
}

function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
}

function bogotaParts(iso: string): Record<'day' | 'month' | 'year' | 'hour' | 'minute', string> {
  const formatter = new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(iso)).map((part) => [part.type, part.value]),
  );
  return {
    day: parts.day ?? '',
    month: parts.month ?? '',
    year: parts.year ?? '',
    hour: parts.hour ?? '',
    minute: parts.minute ?? '',
  };
}

/** Un evento de la línea de tiempo del lote. */
export interface ImportTimelineEvent {
  title: string;
  detail: string;
}

/**
 * Arma la línea de tiempo del lote. Un evento sin fecha todavía no pasó, así
 * que no aparece.
 *
 * @param batch Lote con sus fechas.
 * @returns Eventos en orden.
 */
export function importTimeline(batch: ImportBatchSummary): ImportTimelineEvent[] {
  const events: ImportTimelineEvent[] = [
    {
      title: 'Archivo subido',
      detail: batch.uploadedByEmail
        ? `${formatBogotaDateTime(batch.createdAt)} · por ${batch.uploadedByEmail}`
        : formatBogotaDateTime(batch.createdAt),
    },
  ];
  if (batch.validatedAt) {
    const result =
      batch.errorCount === 0 ? 'sin errores' : pluralize(batch.errorCount, 'error', 'errores');
    events.push({
      title: 'Archivo revisado',
      detail: `${formatBogotaTime(batch.validatedAt)} · ${pluralize(batch.totalRows, 'fila', 'filas')}, ${result}`,
    });
  }
  if (batch.status === ImportStatus.IMPORTED && batch.finishedAt) {
    events.push({
      title: 'Importación guardada',
      detail: `${formatBogotaTime(batch.finishedAt)} · ${importedBreakdown(batch)}`,
    });
  }
  if (batch.invitationsSentAt && batch.invitationsSent) {
    events.push({
      title: 'Invitaciones enviadas',
      detail: `${formatBogotaTime(batch.invitationsSentAt)} · ${pluralize(batch.invitationsSent, 'correo', 'correos')}`,
    });
  }
  return events;
}

/**
 * Estudiantes que de verdad cambiaron. `updateCount` cuenta también las filas
 * que venían iguales a lo que ya había guardado.
 *
 * @param batch Lote confirmado.
 */
export function updatedStudents(batch: ImportBatchSummary): number {
  return batch.updateCount - (batch.unchangedCount ?? 0);
}

/**
 * Desglose de lo que se guardó. "Sin cambios" solo aparece si hubo alguno.
 *
 * @param batch Lote en `IMPORTED`.
 * @returns Por ejemplo "80 nuevos, 15 actualizados y 3 sin cambios".
 */
export function importedBreakdown(batch: ImportBatchSummary): string {
  const created = pluralize(batch.newCount, 'nuevo', 'nuevos');
  const updated = pluralize(updatedStudents(batch), 'actualizado', 'actualizados');
  return batch.unchangedCount
    ? `${created}, ${updated} y ${batch.unchangedCount.toLocaleString('es-CO')} sin cambios`
    : `${created} y ${updated}`;
}

/**
 * Cómo van las invitaciones de un lote importado. Una en espera puede estar en
 * la cola o aguardando el cupo diario, así que no prometemos qué día sale.
 *
 * @param batch Lote en `IMPORTED`.
 * @returns El texto, o `null` si el lote no tiene invitaciones.
 */
export function invitationsStatusText(batch: ImportBatchSummary): string | null {
  if (!batch.invitationsTotal) return null;
  const sent = batch.invitationsSent ?? 0;
  const pending = batch.invitationsPending ?? 0;
  const failed = batch.invitationsFailed ?? 0;
  const parts = [`${sent} de ${batch.invitationsTotal} enviadas`];
  if (pending > 0) parts.push(`${pending} en espera`);
  if (failed > 0) parts.push(`${failed} sin poder enviarse`);
  return `Invitaciones por correo: ${parts.join(', ')}.`;
}

/**
 * Si tiene sentido ofrecer "Intentar de nuevo". Un lote que chocó con datos
 * nuevos (`CONFLICT`) no se puede reintentar: hay que subir el archivo otra vez.
 *
 * @param batch Lote en `FAILED`.
 */
export function canRetryImport(batch: ImportBatchSummary): boolean {
  return batch.failureReason !== ImportFailureReason.CONFLICT;
}
