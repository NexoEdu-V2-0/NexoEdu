import { useQuery } from '@tanstack/react-query';

/** Polígono de un barrio. */
export interface NeighborhoodShape {
  /** `neighborhoods.code`, o `null` si el barrio no está en el catálogo. */
  code: string | null;
  name: string | null;
  /** Coordenadas de un `MultiPolygon` de GeoJSON: longitud, latitud. */
  coordinates: [number, number][][][];
}

interface ShapesFile {
  features: {
    properties: Pick<NeighborhoodShape, 'code' | 'name'>;
    geometry: Pick<NeighborhoodShape, 'coordinates'>;
  }[];
}

async function fetchShapes(): Promise<NeighborhoodShape[]> {
  // Es un archivo de la propia web (public/geo), no de la API: por eso no usa apiFetch.
  const response = await fetch('/geo/barranquilla-barrios.geojson');
  if (!response.ok) throw new Error('No se pudo cargar el mapa de barrios.');
  const { features } = (await response.json()) as ShapesFile;
  return features.map(({ properties, geometry }) => ({
    ...properties,
    coordinates: geometry.coordinates,
  }));
}

/** Límites de los barrios. No cambian, así que se piden una sola vez. */
export function useNeighborhoodShapes() {
  return useQuery({ queryKey: ['neighborhood-shapes'], queryFn: fetchShapes, staleTime: Infinity });
}
