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
