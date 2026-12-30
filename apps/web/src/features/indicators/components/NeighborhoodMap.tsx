import 'leaflet/dist/leaflet.css';
import { GeoJSON as LeafletGeoJSON, latLngBounds, type LatLng, type PathOptions } from 'leaflet';
import { useEffect, useMemo } from 'react';
import { MapContainer, Polygon, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { mapShade, mapValueText, type MapIndicator, type NeighborhoodRow } from '../district.rules';
import type { NeighborhoodShape } from '../neighborhood-shapes';

/** Propiedades de {@link NeighborhoodMap}. */
export interface NeighborhoodMapProps {
  shapes: NeighborhoodShape[];
  rows: NeighborhoodRow[];
  indicator: MapIndicator;
  /** Código del barrio elegido. */
  selected: string | null;
  /** Códigos que se encuadran; vacío encuadra todo lo que se ve. */
  focus: string[];
  onSelect: (code: string) => void;
}

interface Area {
  key: string;
  name: string | null;
  row: NeighborhoodRow | undefined;
  positions: LatLng[][][];
}

const CENTER: [number, number] = [10.98, -74.81];
const HIDDEN_PATTERN = 'map-hidden';

/** Mapa de los barrios pintados según un indicador, sobre OpenStreetMap. */
export function NeighborhoodMap({
  shapes,
  rows,
  indicator,
  selected,
  focus,
  onSelect,
}: NeighborhoodMapProps) {
  const areas = useMemo<Area[]>(() => {
    const byCode = new Map(rows.map((row) => [row.code, row]));
    return shapes.map(({ code, name, coordinates }, index) => ({
      key: code ?? `sin-codigo-${index}`,
      name,
      row: code ? byCode.get(code) : undefined,
      // GeoJSON trae longitud y latitud; Leaflet las quiere al revés.
      positions: LeafletGeoJSON.coordsToLatLngs(coordinates, 2) as LatLng[][][],
    }));
  }, [shapes, rows]);
  // El elegido se dibuja de último, para que su borde no quede debajo de los vecinos.
  const drawn = areas
    .filter((area) => area.row)
    .sort((a, b) => Number(a.key === selected) - Number(b.key === selected));
  const framed = drawn.filter((area) => focus.includes(area.key));

  return (
    <>
      <svg aria-hidden="true" className="absolute size-0">
        <pattern
          id={HIDDEN_PATTERN}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="6" height="6" fill="var(--color-baq-blue-50)" />
          <rect width="2" height="6" fill="var(--color-baq-blue-300)" />
        </pattern>
      </svg>
      <MapContainer
        center={CENTER}
        zoom={12}
        // Empieza apagado para que la rueda baje por la página; lo enciende un clic.
        scrollWheelZoom={false}
        // isolate: las capas de Leaflet usan z-index altos y taparían la cabecera.
        className="isolate h-85 w-full sm:h-130"
      >
        {/* La CSP permite los subdominios de tile.openstreetmap.org, por eso va {s}. */}
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · Barrios: <a href="https://www.datos.gov.co/d/qui6-qeux">Alcaldía de Barranquilla</a> (CC BY-SA 4.0)'
        />
        <FitTo areas={framed.length > 0 ? framed : drawn} />
        <WheelZoomOnClick />
        {drawn.map(({ key, row, positions }) =>
          row ? (
            <Polygon
              key={key}
              positions={positions}
              pathOptions={areaStyle(row, indicator, key === selected)}
              eventHandlers={{ click: () => onSelect(key) }}
            >
              <Tooltip sticky>
                <strong className="block font-brand text-sm">{row.name}</strong>
                <span className="block text-text-secondary">{row.locality}</span>
                {mapValueText(row, indicator)}
              </Tooltip>
            </Polygon>
          ) : null,
        )}
      </MapContainer>
    </>
  );
}

/** La rueda acerca el mapa solo después de un clic, y vuelve a bajar la página al salir. */
function WheelZoomOnClick() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const enable = () => map.scrollWheelZoom.enable();
    const disable = () => map.scrollWheelZoom.disable();
    map.on('click', enable);
    // Se usa el evento del navegador: el `mouseout` de Leaflet no siempre llega al
    // mapa si el puntero sale justo desde encima de un barrio.
    container.addEventListener('mouseleave', disable);
    return () => {
      map.off('click', enable);
      container.removeEventListener('mouseleave', disable);
    };
  }, [map]);
  return null;
}

/** Mueve el mapa cuando cambia lo que hay que encuadrar (localidad o barrio elegido). */
function FitTo({ areas }: { areas: Area[] }) {
  const map = useMap();
  // Los datos se refrescan sin cambiar los barrios: solo se mueve si la lista es otra.
  const key = areas
    .map((area) => area.key)
    .sort()
    .join();
  useEffect(() => {
    const points = areas.flatMap((area) => area.positions.flat(2));
    if (points.length > 0) {
      map.fitBounds(latLngBounds(points), { padding: [16, 16], maxZoom: 15 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` resume a `areas`.
  }, [map, key]);
  return null;
}

function areaStyle(row: NeighborhoodRow, indicator: MapIndicator, selected: boolean): PathOptions {
  const shade = mapShade(row, indicator);
  const scale = indicator === 'neither' ? 'orange' : 'blue';
  const fillColor =
    shade === 'hidden'
      ? `url(#${HIDDEN_PATTERN})`
      : shade === 'empty'
        ? 'var(--color-baq-blue-100)'
        : `var(--color-data-${scale}-${shade + 1})`;
  return {
    fillColor,
    fillOpacity: shade === 'empty' ? 0.4 : 0.88,
    color: selected ? 'var(--color-baq-blue-600)' : 'var(--color-baq-blue-500)',
    weight: selected ? 3.5 : 1,
    dashArray: shade === 'empty' && !selected ? '3 3' : undefined,
  };
}
