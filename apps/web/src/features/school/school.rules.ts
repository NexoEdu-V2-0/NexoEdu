import type { MySchool, SchoolContactValues, UpdateSchoolContactRequest } from './types';

const CONTACT_FIELDS = ['address', 'phone', 'email', 'website'] as const;
// El rector se edita junto al contacto, pero no cuenta como dato de contacto faltante.
const EDITABLE_FIELDS = ['principalName', ...CONTACT_FIELDS] as const;

/** Valores con los que abre "Editar datos de contacto". */
export function toContactForm(school: MySchool): SchoolContactValues {
  return {
    principalName: school.principalName ?? '',
    address: school.address ?? '',
    phone: school.phone ?? '',
    email: school.email ?? '',
    website: school.website ?? '',
  };
}

/**
 * Arma el cuerpo con solo los datos que cambiaron.
 *
 * @returns Los cambios, o `null` si no hay ninguno.
 */
export function buildContactUpdate(
  school: MySchool,
  values: SchoolContactValues,
): UpdateSchoolContactRequest | null {
  const changes: UpdateSchoolContactRequest = {};
  for (const field of EDITABLE_FIELDS) {
    const value = values[field] || null;
    if (value !== school[field]) changes[field] = value;
  }
  return Object.keys(changes).length > 0 ? changes : null;
}

/** Si al colegio le falta algún dato de contacto. */
export function hasMissingContact(school: MySchool): boolean {
  return CONTACT_FIELDS.some((field) => !school[field]);
}

/** Solo las direcciones web se pintan como enlace (nunca `javascript:` ni parecidos). */
export function isWebUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}
