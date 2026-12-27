import { ISOTIPO_BODY_PATH, ISOTIPO_LEAF_PATH } from './isotipo-paths';

// Lienzo del número, en unidades del diseño de escritorio. El SVG se escala solo
// con el ancho disponible, así que en 360 px se ve igual pero más pequeño.
const WIDTH = 620;
const HEIGHT = 250;
const TILE_WIDTH = 31;
const TILE_HEIGHT = 21;

interface Tile {
  x: number;
  y: number;
  opacity: number;
}

/**
 * Reparte los isotipos en una malla inclinada que cubre todo el lienzo.
 * Algunos salen más marcados para que el relleno no se vea plano; se eligen con
 * una cuenta fija (no al azar) para que la pantalla se vea igual en cada carga.
 */
function buildTiles(): Tile[] {
  const tiles: Tile[] = [];
  for (let i = -14; i <= 14; i++) {
    for (let j = -14; j <= 14; j++) {
      const x = -36 + 44 * i + 22 * j;
      const y = -22 - 27.4 * i + 35.1 * j;
      const visible = x > -TILE_WIDTH && x < WIDTH && y > -TILE_HEIGHT && y < HEIGHT + TILE_HEIGHT;
      if (visible) {
        tiles.push({ x, y, opacity: (i * 7 + j * 13) % 5 === 0 ? 0.45 : 0.22 });
      }
    }
  }
  return tiles;
}

const TILES = buildTiles();

/**
 * Número "404" grande, relleno de isotipos sobre un degradado verde.
 * Es decorativo (aria-hidden): el mensaje accesible lo da el texto de la página.
 */
export function NotFoundNumber() {
  return (
    <svg
      aria-hidden="true"
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="block h-auto max-w-full"
    >
      <defs>
        {/* Verdes del degradado: tonos de apoyo del diseño, entre el verde 400 y el 700 de la marca. */}
        <linearGradient id="nf-number-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2fae58" />
          <stop offset="0.55" stopColor="#1f8a4a" />
          <stop offset="1" stopColor="#17703c" />
        </linearGradient>
        <symbol id="nf-number-isotipo" viewBox="60 130 556 378">
          <path d={ISOTIPO_BODY_PATH} fill="currentColor" />
          <path d={ISOTIPO_LEAF_PATH} fill="#ffea00" />
        </symbol>
        {/* Solo se ve el relleno donde el texto "404" está en blanco. */}
        <mask id="nf-number-mask">
          <rect width={WIDTH} height={HEIGHT} fill="#000" />
          <text
            x={WIDTH / 2}
            y="215"
            textAnchor="middle"
            fontFamily="'Jost Variable', Jost, system-ui, sans-serif"
            fontWeight="700"
            fontSize="260"
            letterSpacing="-5"
            fill="#fff"
          >
            404
          </text>
        </mask>
      </defs>
      <g mask="url(#nf-number-mask)">
        <rect width={WIDTH} height={HEIGHT} fill="url(#nf-number-gradient)" />
        {TILES.map((tile) => (
          <use
            key={`${tile.x}-${tile.y}`}
            href="#nf-number-isotipo"
            x={tile.x}
            y={tile.y}
            width={TILE_WIDTH}
            height={TILE_HEIGHT}
            color="#ffffff"
            opacity={tile.opacity}
          />
        ))}
      </g>
    </svg>
  );
}
