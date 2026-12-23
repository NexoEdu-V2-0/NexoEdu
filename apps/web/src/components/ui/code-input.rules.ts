/** Dígitos de los códigos de las apps de autenticación. */
export const CODE_LENGTH = 6;

/**
 * Deja solo los dígitos del código. Muchas apps lo copian con un espacio en la
 * mitad ("123 456"), así que se limpia antes de cortar a seis.
 *
 * @param text Lo que se escribió o se pegó.
 */
export function cleanCode(text: string): string {
  return text.replace(/\D/g, '').slice(0, CODE_LENGTH);
}
