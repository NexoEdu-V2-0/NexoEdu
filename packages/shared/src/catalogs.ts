/**
 * Item genérico de un catálogo con clave natural (tipos de documento, géneros,
 * grados). Para la geografía de Barranquilla se usan {@link Locality} y
 * {@link Neighborhood}, que llevan además su jerarquía.
 */
export interface CatalogItem {
  /** Clave natural del catálogo (por ejemplo "CC", "0", "11"). */
  code: string;
  /** Nombre legible para mostrar en la interfaz. */
  name: string;
}

/** Una de las 5 localidades de Barranquilla. */
export interface Locality {
  /** Id numérico de la localidad. */
  id: number;
  /** Código corto de la localidad. */
  code: string;
  /** Nombre de la localidad. */
  name: string;
}

/** Uno de los 187 barrios de Barranquilla, agrupado bajo su localidad. */
export interface Neighborhood {
  /** Id numérico del barrio. */
  id: number;
  /** Id de la localidad a la que pertenece. */
  localityId: number;
  /** Nombre del barrio. */
  name: string;
  /** Código corto del barrio. */
  code: string;
}

/**
 * Respuesta completa de `GET /catalogs`: todo lo que necesita el frontend
 * para llenar selects sin volver a pedirlo por separado.
 */
export interface CatalogsResponse {
  documentTypes: CatalogItem[];
  genders: CatalogItem[];
  grades: CatalogItem[];
  localities: Locality[];
  neighborhoods: Neighborhood[];
}
