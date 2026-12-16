import {
  IMPORT_SORT_FIELDS,
  ImportStatus,
  type ImportBatchSummary,
  type ImportInvitationsForecast,
  type ImportRowError,
  type ListImportsQuery,
} from '@nexoedu/shared';

/** Cargas por página en el historial (el diseño muestra "Mostrando 1–10 de …"). */
export const IMPORTS_PAGE_SIZE = 10;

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
 * Decide si el lote se debe refrescar solo. Mientras está revisándose o
 * guardándose el estado cambia sin que la persona haga nada.
 *
 * @param status Estado actual, o `undefined` si aún no cargó.
 * @returns Milisegundos entre refrescos, o `false` para no refrescar.
 */
export function importRefetchInterval(status: ImportStatus | undefined): number | false {
  return status === ImportStatus.VALIDATING || status === ImportStatus.IMPORTING
    ? IMPORT_REFETCH_MS
    : false;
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
    pageSize: IMPORTS_PAGE_SIZE,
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
 * Ojo: `search`, `status` y `sort` todavía son pendiente back (HU-40) y la API
 * responde 400 si llegan. Por eso no se mandan vacíos ni por defecto: la lista
 * sin filtros funciona hoy contra la API real.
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
 * Arma la línea de tiempo del lote con lo que la API sí manda. Las fechas de
 * revisión e invitaciones son pendiente back (HU-40): si no llegan, ese evento
 * no aparece (no inventamos la hora).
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
      detail: `${formatBogotaTime(batch.finishedAt)} · ${pluralize(batch.newCount, 'nuevo', 'nuevos')} y ${pluralize(batch.updateCount, 'actualizado', 'actualizados')}`,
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
 * Cuántas invitaciones salen hoy y cuántas otro día, con lo que manda la API.
 * Primero se usa el pronóstico (pendiente back de HU-40); si no llega, la
 * respuesta de la confirmación (`invitationsPending`, HU-38). Sin ninguno de
 * los dos devuelve `null` y la pantalla no dice números.
 *
 * @param newCount Estudiantes nuevos del lote (a cada uno le llega una invitación).
 * @param forecast Pronóstico de la API, si llegó.
 * @param pending Correos en espera tras confirmar, si llegó.
 */
export function invitationsSplit(
  newCount: number,
  forecast: ImportInvitationsForecast | null | undefined,
  pending: number | null | undefined,
): ImportInvitationsForecast | null {
  if (forecast) return forecast;
  if (pending === null || pending === undefined) return null;
  // `pending` cuenta toda la cola de correo, no solo este lote: nunca pasamos de newCount.
  const later = Math.min(pending, newCount);
  return { today: newCount - later, later };
}
