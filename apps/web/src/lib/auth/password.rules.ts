/**
 * Largo mínimo de una contraseña. Es el mismo que valida la API en
 * `POST /auth/activate` (contratos.md §5). La lista de contraseñas comunes
 * solo la revisa la API: si la rechaza, el error llega en el campo `password`.
 */
export const PASSWORD_MIN_LENGTH = 10;

/** Nivel de seguridad que muestra el indicador, de menos a más. */
export type PasswordStrength = 'empty' | 'weak' | 'fair' | 'good' | 'strong';

/**
 * Califica una contraseña para el indicador de seguridad de la activación.
 *
 * Es solo una ayuda visual: la API decide si la acepta. Por debajo del mínimo
 * siempre es "débil", aunque mezcle de todo, porque la API la va a rechazar.
 * Desde el mínimo, suma un punto por cada tipo de carácter (minúsculas,
 * mayúsculas, números y símbolos) y otro si es bastante más larga (14 o más):
 * una frase larga es tan buena como una clave corta con muchos símbolos.
 *
 * @param password Lo que escribió la persona.
 * @returns El nivel; `empty` si no ha escrito nada.
 */
export function passwordStrength(password: string): PasswordStrength {
  if (password.length === 0) return 'empty';
  if (password.length < PASSWORD_MIN_LENGTH) return 'weak';

  const kinds = [/[a-záéíóúñ]/, /[A-ZÁÉÍÓÚÑ]/, /\d/, /[^\p{L}\d]/u].filter((pattern) =>
    pattern.test(password),
  ).length;
  const points = kinds + (password.length >= 14 ? 1 : 0);

  if (points <= 1) return 'weak';
  if (points === 2) return 'fair';
  if (points === 3) return 'good';
  return 'strong';
}

/**
 * Indica si la contraseña mezcla al menos dos de: mayúsculas, números y
 * símbolos. Es la sugerencia del globo de requisitos, no una regla de la API.
 *
 * @param password Lo que escribió la persona.
 */
export function hasMixedCharacters(password: string): boolean {
  const kinds = [/[A-ZÁÉÍÓÚÑ]/, /\d/, /[^\p{L}\d]/u];
  return kinds.filter((pattern) => pattern.test(password)).length >= 2;
}
