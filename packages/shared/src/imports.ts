/**
 * Contrato de la carga masiva de estudiantes (HU-36): las columnas de la
 * plantilla oficial. El generador de la plantilla (API) y el lector de la
 * carga (HU-37) leen esta misma lista, así que no se pueden desalinear.
 */

/** Una columna de la plantilla oficial de carga masiva. */
export interface ImportColumn {
  /** Nombre del campo en camelCase, el que usa el resto del código. */
  key: string;
  /** Encabezado fijo del archivo, en snake_case y en español. */
  header: string;
  /** Si la fila es inválida cuando la celda viene vacía. */
  required: boolean;
  /** Valor de ejemplo (se muestra en la hoja de instrucciones y en la documentación). */
  example: string;
  /** Explicación para el administrador del colegio, en español. */
  description: string;
}

/**
 * Columnas de la plantilla, en el orden exacto en que van en el archivo.
 *
 * Regla de valores (decidida): `tipo_documento`, `genero` y `grado` se escriben
 * con su CÓDIGO del catálogo (TI, M, 11). `localidad` y `barrio` se escriben con
 * su NOMBRE, porque el administrador no conoce los ids; los nombres de los 187
 * barrios son únicos. `por_graduarse` se escribe SI o NO.
 */
export const IMPORT_COLUMNS: readonly ImportColumn[] = [
  {
    key: 'documentType',
    header: 'tipo_documento',
    required: true,
    example: 'TI',
    description: 'Código del tipo de documento (por ejemplo TI, CC, RC). Elige de la lista.',
  },
  {
    key: 'documentNumber',
    header: 'numero_documento',
    required: true,
    example: '1043123456',
    description:
      'Número de documento del estudiante. Solo dígitos y letras, sin puntos ni espacios. No se puede repetir.',
  },
  {
    key: 'firstNames',
    header: 'nombres',
    required: true,
    example: 'Ana María',
    description: 'Nombres del estudiante.',
  },
  {
    key: 'lastNames',
    header: 'apellidos',
    required: true,
    example: 'Pérez Gómez',
    description: 'Apellidos del estudiante.',
  },
  {
    key: 'birthDate',
    header: 'fecha_nacimiento',
    required: true,
    example: '2010-05-03',
    description: 'Fecha de nacimiento en formato AAAA-MM-DD.',
  },
  {
    key: 'gender',
    header: 'genero',
    required: true,
    example: 'F',
    description: 'Código del género (por ejemplo F o M). Elige de la lista.',
  },
  {
    key: 'email',
    header: 'correo',
    required: true,
    example: 'ana.perez@example.com',
    description:
      'Correo del estudiante o de su acudiente. Con este correo se activa la cuenta y no se puede repetir.',
  },
  {
    key: 'phone',
    header: 'telefono',
    required: false,
    example: '3001234567',
    description: 'Teléfono de contacto.',
  },
  {
    key: 'address',
    header: 'direccion',
    required: false,
    example: 'Calle 45 # 12-34',
    description: 'Dirección de residencia.',
  },
  {
    key: 'locality',
    header: 'localidad',
    required: true,
    example: 'Suroccidente',
    description: 'NOMBRE de la localidad de residencia. Elige de la lista.',
  },
  {
    key: 'neighborhood',
    header: 'barrio',
    required: true,
    example: 'Alfonso López',
    description: 'NOMBRE del barrio de residencia. Debe pertenecer a la localidad indicada.',
  },
  {
    key: 'grade',
    header: 'grado',
    required: true,
    example: '11',
    description: 'Código del grado actual (por ejemplo 9, 10, 11). Elige de la lista.',
  },
  {
    key: 'group',
    header: 'grupo',
    required: false,
    example: '11A',
    description: 'Grupo o curso dentro del grado.',
  },
  {
    key: 'readyToGraduate',
    header: 'por_graduarse',
    required: false,
    example: 'NO',
    description:
      'SI o NO. Solo aplica al grado 11 (estudiantes que se gradúan este año). Si se deja vacío se toma como NO.',
  },
];

/** Formatos en los que se puede descargar la plantilla. */
export const IMPORT_TEMPLATE_FORMATS = ['xlsx', 'csv'] as const;

/** Un formato válido de descarga de la plantilla. */
export type ImportTemplateFormat = (typeof IMPORT_TEMPLATE_FORMATS)[number];

/** Estados de un lote de carga masiva (espeja el enum `ImportStatus` del tenant). */
export const ImportStatus = {
  VALIDATING: 'VALIDATING',
  INVALID: 'INVALID',
  VALID: 'VALID',
  IMPORTING: 'IMPORTING',
  IMPORTED: 'IMPORTED',
  FAILED: 'FAILED',
} as const;

/** Estado de un lote: se valida, queda válido o inválido, se importa o falla. */
export type ImportStatus = (typeof ImportStatus)[keyof typeof ImportStatus];

/**
 * Qué pasaría con una fila válida al confirmar la carga (ADR 0014).
 * Un documento que ya existe en ESTE mismo colegio no es un error: se actualiza.
 */
export const ImportRowAction = {
  /** El documento no existe: se crea el estudiante. */
  CREATE: 'CREATE',
  /** El documento ya existe en este colegio: se actualizan sus datos. */
  UPDATE: 'UPDATE',
} as const;

/** Acción que se aplicará a una fila válida. */
export type ImportRowAction = (typeof ImportRowAction)[keyof typeof ImportRowAction];

/** Motivos por los que una fila de la carga es inválida. */
export const ImportRowErrorCode = {
  /** Falta un dato obligatorio. */
  REQUIRED: 'REQUIRED',
  /** El valor no tiene el formato esperado (fecha, correo, documento...). */
  INVALID_FORMAT: 'INVALID_FORMAT',
  /** El código o nombre no existe en el catálogo (tipo de documento, género, grado, localidad...). */
  NOT_IN_CATALOG: 'NOT_IN_CATALOG',
  /** El barrio no pertenece a la localidad indicada. */
  NEIGHBORHOOD_NOT_IN_LOCALITY: 'NEIGHBORHOOD_NOT_IN_LOCALITY',
  /** La fecha de nacimiento da una edad fuera del rango permitido. */
  INVALID_AGE: 'INVALID_AGE',
  /** Se marcó "por graduarse" en un grado distinto de 11. */
  GRADUATION_ONLY_GRADE_11: 'GRADUATION_ONLY_GRADE_11',
  /** El documento o el correo se repite en otra fila del mismo archivo. */
  DUPLICATE_IN_FILE: 'DUPLICATE_IN_FILE',
  /** El documento ya pertenece a un estudiante de otro colegio. */
  DOCUMENT_IN_OTHER_SCHOOL: 'DOCUMENT_IN_OTHER_SCHOOL',
  /** El correo ya lo usa otra cuenta. */
  EMAIL_TAKEN: 'EMAIL_TAKEN',
} as const;

/** Código del motivo por el que falló una fila. */
export type ImportRowErrorCode = (typeof ImportRowErrorCode)[keyof typeof ImportRowErrorCode];

/** Un error de validación en una fila del archivo cargado. */
export interface ImportRowError {
  /** Número de fila como lo ve el administrador en el archivo (desde 1; el encabezado es la fila 1, así que la primera de datos es la 2). */
  rowNumber: number;
  /** Encabezado de la plantilla (por ejemplo `numero_documento`), o null si el error es de toda la fila. */
  column: string | null;
  code: ImportRowErrorCode;
  /** Explicación en español para el administrador. */
  message: string;
}

/** Resumen de un lote de carga masiva (historial y respuesta al subir el archivo). */
export interface ImportBatchSummary {
  id: string;
  fileName: string;
  status: ImportStatus;
  totalRows: number;
  errorCount: number;
  /** Filas que crearían estudiantes (0 si el lote es INVALID). */
  newCount: number;
  /**
   * Filas que actualizarían estudiantes que ya existen (0 si el lote es INVALID).
   * El diálogo de confirmación (HU-40) lo usa para avisar cuántos se sobrescriben (ADR 0014).
   */
  updateCount: number;
  /** Se queda en 0 hasta que HU-38 confirma la carga; ahí se llena con el resultado. */
  importedCount: number;
  /**
   * Solo lo llena la respuesta de `POST /imports/:id/confirm` (HU-38): cuántos correos quedan
   * en espera en la cola de correo justo después de encolar las invitaciones, porque el límite
   * diario puede pasarlas a otro día (0 si no hay Redis). En `GET /imports` y
   * `GET /imports/:id` sigue en null, porque no se guarda en la base.
   */
  invitationsPending: number | null;
  uploadedByUserId: string;
  /** Fecha ISO 8601 en UTC. */
  createdAt: string;
  /** Fecha ISO 8601 en UTC; null mientras el lote no termina. */
  finishedAt: string | null;

  // Campos que pide la pantalla de carga masiva (HU-40) y que el back todavía no
  // llena: son opcionales para que la API siga compilando. Ver docs/context/DEBT.md,
  // "Pendiente back de HU-40". Si no llegan, la pantalla no muestra ese bloque.

  /** Pendiente back (HU-40): correo de quien subió el archivo ("Subido por …" y línea de tiempo). */
  uploadedByEmail?: string;
  /** Pendiente back (HU-40): fecha ISO 8601 en UTC en que terminó la revisión (VALID o INVALID). */
  validatedAt?: string | null;
  /** Pendiente back (HU-40): invitaciones ya enviadas de este lote ("80 de 80 enviadas"). */
  invitationsSent?: number | null;
  /** Pendiente back (HU-40): fecha ISO 8601 en UTC del último envío de invitaciones del lote. */
  invitationsSentAt?: string | null;
  /** Pendiente back (S3 · HU-39): avance de 0 a 100 mientras el lote está en IMPORTING. */
  progress?: number;
}

/** Cuántas invitaciones saldrían al confirmar, según el límite diario de correos. */
export interface ImportInvitationsForecast {
  /** Las que salen hoy. */
  today: number;
  /** Las que quedan para otro día por el límite diario. */
  later: number;
}

/** Detalle de un lote: el resumen más los errores por fila. */
export interface ImportBatchDetail extends ImportBatchSummary {
  /** Vacío salvo que el lote sea INVALID. Va ordenado por `rowNumber`. */
  errors: ImportRowError[];
  /**
   * Pendiente back (HU-40): pronóstico de invitaciones antes de confirmar. Solo con el
   * lote en VALID; null en los demás estados.
   */
  invitationsForecast?: ImportInvitationsForecast | null;
}

/** Campos por los que se puede ordenar el historial de cargas. */
export const IMPORT_SORT_FIELDS = ['fileName', 'createdAt', 'totalRows', 'errorCount'] as const;

/** Un campo de orden del historial. */
export type ImportSortField = (typeof IMPORT_SORT_FIELDS)[number];

/**
 * Consulta de `GET /imports`. Hoy la API solo acepta `page` y `pageSize`.
 * `search`, `status` y `sort` son **pendiente back (HU-40)**: hasta que lleguen,
 * la API responde 400 si se mandan (`forbidNonWhitelisted`).
 */
export interface ListImportsQuery {
  /** Página, desde 1. */
  page: number;
  /** Tamaño de página (máximo 100). */
  pageSize: number;
  /** Pendiente back (HU-40): parte del nombre del archivo, sin distinguir mayúsculas. */
  search?: string;
  /** Pendiente back (HU-40): solo los lotes en este estado. */
  status?: ImportStatus;
  /** Pendiente back (HU-40): `campo` ascendente o `-campo` descendente. Por defecto `-createdAt`. */
  sort?: ImportSortField | `-${ImportSortField}`;
}

/** Encabezados del reporte `errors.csv`, en este orden. */
export const IMPORT_ERRORS_CSV_HEADERS = ['fila', 'columna', 'codigo', 'mensaje'] as const;
