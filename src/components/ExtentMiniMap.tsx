import React from 'react';
import type { Header } from 'pmtiles';

interface ExtentMiniMapProps {
  header: Header;
  onFitBounds?: () => void;
  compact?: boolean;
}

// Simplified equirectangular continent outlines in SVG space (360 x 180: x = lon+180, y = 90-lat)
const WORLD_PATHS = [
  // North America
  'M12,26 L26,20 L48,18 L72,20 L92,26 L108,34 L120,40 L114,48 L106,56 L98,66 L90,74 L84,82 L76,82 L68,72 L60,64 L52,58 L40,52 L28,44 L18,36 Z',
  // Greenland
  'M124,10 L146,8 L154,18 L142,28 L128,26 L120,18 Z',
  // South America
  'M96,86 L112,84 L126,92 L134,104 L132,118 L124,132 L114,146 L104,154 L98,144 L96,126 L92,108 L90,96 Z',
  // Europe
  'M172,24 L188,20 L204,22 L214,28 L210,40 L198,46 L186,48 L174,44 L168,36 Z',
  // UK
  'M168,32 L173,30 L174,36 L169,38 Z',
  // Africa
  'M166,52 L184,50 L204,54 L218,64 L224,78 L220,96 L210,116 L198,132 L188,128 L182,110 L176,94 L164,82 L160,68 Z',
  // Asia
  'M206,20 L236,16 L272,18 L308,24 L326,34 L320,48 L304,56 L292,68 L278,76 L262,74 L248,66 L236,68 L224,62 L214,52 L208,38 Z',
  // India
  'M248,64 L264,66 L258,84 L250,82 Z',
  // Japan
  'M314,46 L320,42 L324,52 L316,58 Z',
  // Southeast Asia / Indonesia
  'M276,82 L292,84 L306,88 L302,96 L284,94 L274,88 Z',
  // Australia
  'M288,112 L312,110 L328,120 L330,136 L318,144 L298,142 L286,130 Z',
  // New Zealand
  'M340,138 L346,134 L348,144 L342,150 Z',
  // Antarctica
  'M24,166 L108,162 L186,164 L272,162 L338,166 L348,176 L14,176 Z',
];

function lonToX(lon: number): number {
  return Math.max(0, Math.min(360, lon + 180));
}

function latToY(lat: number): number {
  return Math.max(0, Math.min(180, 90 - lat));
}

export const ExtentMiniMap: React.FC<ExtentMiniMapProps> = ({
  header,
  onFitBounds,
  compact = false,
}) => {
  const x1 = lonToX(header.minLon);
  const x2 = lonToX(header.maxLon);
  const y1 = latToY(header.maxLat);
  const y2 = latToY(header.minLat);

  const rawW = Math.max(0, x2 - x1);
  const rawH = Math.max(0, y2 - y1);
  const isTiny = rawW < 10 || rawH < 10;

  const boxW = Math.max(rawW, 5);
  const boxH = Math.max(rawH, 5);
  const boxX = rawW < 5 ? (x1 + x2) / 2 - boxW / 2 : x1;
  const boxY = rawH < 5 ? (y1 + y2) / 2 - boxH / 2 : y1;

  const cx = lonToX(header.centerLon);
  const cy = latToY(header.centerLat);

  return (
    <button
      type="button"
      onClick={onFitBounds}
      title="Click to fit map to archive extent"
      className={`group relative w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-100/80 dark:bg-slate-950 transition-colors hover:border-blue-500 dark:hover:border-blue-400 cursor-pointer block ${
        compact ? 'aspect-[2/1]' : 'aspect-[2/1]'
      }`}
    >
      <svg
        viewBox="0 0 360 180"
        className="w-full h-full block"
        aria-label="World mini-map showing archive bounding box extent"
      >
        {/* Subtle graticule */}
        {[60, 120, 180, 240, 300].map((gx) => (
          <line
            key={`gx-${gx}`}
            x1={gx}
            y1={0}
            x2={gx}
            y2={180}
            className="stroke-slate-200 dark:stroke-slate-800/80"
            strokeWidth={0.6}
          />
        ))}
        {[45, 90, 135].map((gy) => (
          <line
            key={`gy-${gy}`}
            x1={0}
            y1={gy}
            x2={360}
            y2={gy}
            className="stroke-slate-200 dark:stroke-slate-800/80"
            strokeWidth={gy === 90 ? 0.9 : 0.6}
          />
        ))}

        {/* Simplified landmasses */}
        {WORLD_PATHS.map((d, idx) => (
          <path
            key={idx}
            d={d}
            className="fill-slate-300/75 dark:fill-slate-700/70"
          />
        ))}

        {/* Target halo for small city/regional extracts */}
        {isTiny && (
          <circle
            cx={cx}
            cy={cy}
            r={14}
            className="fill-blue-500/15 stroke-blue-600/50 dark:stroke-blue-400/60"
            strokeWidth={1.2}
          />
        )}

        {/* Exact bounding box */}
        <rect
          x={boxX}
          y={boxY}
          width={boxW}
          height={boxH}
          className="fill-blue-600/25 stroke-blue-600 dark:stroke-blue-400"
          strokeWidth={1.6}
        />

        {/* Center marker */}
        <circle
          cx={cx}
          cy={cy}
          r={2.8}
          className="fill-blue-600 dark:fill-blue-400 stroke-white dark:stroke-slate-950"
          strokeWidth={1.2}
        />
      </svg>

      <span className="pointer-events-none absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-white/90 dark:bg-slate-900/90 text-[10px] font-mono text-slate-600 dark:text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity">
        Fit extent
      </span>
    </button>
  );
};
