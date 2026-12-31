// Reglas de los nombres de personas y colegios (HU-80). Las usan los formularios
// y la carga masiva, para que todos los nombres queden guardados igual.

/** Palabras que van en minúscula cuando no abren el nombre: "María de los Ángeles". */
const LOWERCASE_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'y']);

/** Siglas de colegios que siempre van en mayúscula. Si falta alguna, se agrega aquí. */
const SCHOOL_ACRONYMS = new Set(['CDI', 'IE', 'IED', 'IEDT', 'IETD', 'INEM']);

/** Números romanos de dos o más letras, como en "Juan XXIII" o "Pío XII". */
const ROMAN_NUMERAL = /^(?=.{2})X{0,3}(IX|IV|V?I{0,3})$/i;

// Letras (con tildes y ñ), espacios, apóstrofos y guiones; al menos una letra.
export const PERSON_NAME_PATTERN = /^(?=.*\p{L})[\p{L} '’-]+$/u;
// Los colegios además pueden llevar números y puntos: "I.E.D. No. 2".
export const SCHOOL_NAME_PATTERN = /^(?=.*\p{L})[\p{L}\d .'’-]+$/u;

export const PERSON_NAME_MESSAGE = 'solo pueden tener letras, espacios, apóstrofos y guiones.';
export const PRINCIPAL_NAME_MESSAGE = `El nombre del rector(a) ${PERSON_NAME_MESSAGE.replace('solo pueden', 'solo puede')}`;
export const SCHOOL_NAME_MESSAGE =
  'El nombre de la institución solo puede tener letras, números, espacios, puntos, apóstrofos y guiones.';

/**
 * Arregla una palabra escrita toda en mayúscula o toda en minúscula. Si mezcla
 * las dos ("McDonald") se respeta, porque la persona la escribió así a propósito.
 */
function formatWord(word: string, isFirst: boolean): string {
  const lower = word.toLocaleLowerCase('es');
  if (word !== lower && word !== word.toLocaleUpperCase('es')) return word;
  if (!isFirst && LOWERCASE_WORDS.has(lower)) return lower;
  // Mayúscula al comienzo y después de guion o apóstrofo: "Ana-María", "O'Connor".
  return lower.replace(/(^|[-'’])(\p{L})/gu, (_, before: string, letter: string) => {
    return before + letter.toLocaleUpperCase('es');
  });
}

/** Quita espacios de más y junta las tildes que a veces llegan sueltas desde Excel. */
function splitWords(name: string): string[] {
  return name.normalize('NFC').trim().split(/\s+/);
}

/**
 * Da formato a los nombres o apellidos de una persona: "JUAN PÉREZ" → "Juan Pérez".
 * No valida; para eso está {@link PERSON_NAME_PATTERN}.
 *
 * @param name Texto como lo escribieron.
 * @returns El nombre listo para guardar.
 */
export function formatPersonName(name: string): string {
  return splitWords(name)
    .map((word, index) => formatWord(word, index === 0))
    .join(' ');
}

/**
 * Igual que {@link formatPersonName}, pero deja en mayúscula las siglas de los
 * colegios ("IED", "I.E.D.") y los números romanos.
 *
 * @param name Nombre del colegio como lo escribieron.
 * @returns El nombre listo para guardar.
 */
export function formatSchoolName(name: string): string {
  return splitWords(name)
    .map((word, index) => {
      const isAcronym =
        SCHOOL_ACRONYMS.has(word.replaceAll('.', '').toUpperCase()) ||
        /^(\p{L}\.){2,}$/u.test(word) ||
        ROMAN_NUMERAL.test(word);
      return isAcronym ? word.toUpperCase() : formatWord(word, index === 0);
    })
    .join(' ');
}
