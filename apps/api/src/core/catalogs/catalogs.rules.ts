import type { CatalogsResponse } from '@nexoedu/shared';

/**
 * Códigos de catálogo que llegan en un formulario o en una fila de la carga
 * masiva. Todos son opcionales: solo se revisa lo que venga.
 */
export interface CatalogCodes {
  documentTypeCode?: string;
  genderCode?: string;
  gradeCode?: string;
  localityId?: number;
  neighborhoodId?: number;
}

/** Un problema encontrado en un campo, listo para devolverlo en `details`. */
export interface CatalogFieldError {
  field: keyof CatalogCodes;
  message: string;
}

/**
 * Revisa que cada código exista en su catálogo y que el barrio sea de la
 * localidad indicada. Es una función pura (sin base de datos) para poder
 * probarla fácil y reusarla en la carga masiva fila por fila.
 *
 * @param catalogs Catálogos activos (los de `CatalogService.getAll()`).
 * @param codes Códigos a revisar.
 * @returns La lista de errores por campo; vacía si todo está bien.
 */
export function findCatalogErrors(
  catalogs: CatalogsResponse,
  codes: CatalogCodes,
): CatalogFieldError[] {
  const errors: CatalogFieldError[] = [];

  if (
    codes.documentTypeCode !== undefined &&
    !catalogs.documentTypes.some((item) => item.code === codes.documentTypeCode)
  ) {
    errors.push({ field: 'documentTypeCode', message: 'El tipo de documento no existe.' });
  }

  if (
    codes.genderCode !== undefined &&
    !catalogs.genders.some((item) => item.code === codes.genderCode)
  ) {
    errors.push({ field: 'genderCode', message: 'El género no existe.' });
  }

  if (
    codes.gradeCode !== undefined &&
    !catalogs.grades.some((item) => item.code === codes.gradeCode)
  ) {
    errors.push({ field: 'gradeCode', message: 'El grado no existe.' });
  }

  if (
    codes.localityId !== undefined &&
    !catalogs.localities.some((item) => item.id === codes.localityId)
  ) {
    errors.push({ field: 'localityId', message: 'La localidad no existe.' });
  }

  if (codes.neighborhoodId !== undefined) {
    const neighborhood = catalogs.neighborhoods.find((item) => item.id === codes.neighborhoodId);
    if (!neighborhood) {
      errors.push({ field: 'neighborhoodId', message: 'El barrio no existe.' });
    } else if (codes.localityId !== undefined && neighborhood.localityId !== codes.localityId) {
      // Pasa mucho en los Excel: el barrio existe, pero lo pusieron en otra localidad.
      errors.push({
        field: 'neighborhoodId',
        message: 'El barrio no pertenece a la localidad seleccionada.',
      });
    }
  }

  return errors;
}
