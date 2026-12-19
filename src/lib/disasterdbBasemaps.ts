import type { LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import type { BasemapId } from '../types/pmtiles';
import lightStyle from '../basemaps/light.json';
import darkStyle from '../basemaps/dark.json';
import streetsStyle from '../basemaps/streets.json';
import topoStyle from '../basemaps/topo.json';
import satelliteStyle from '../basemaps/satellite.json';

/**
 * DisasterDB WebGL basemaps, snapshotted from EarthMap's buildCartographicStyle
 * (GeoScobie/earthmap main 3db5d0a) and trimmed for Tilelens:
 *  - planet + Sentinel-2 PMTiles served from the R2 public bucket (r2.dev);
 *  - layers that need EarthMap's custom tile protocols (early-*, street-names,
 *    shield points fed at runtime) or maplibre-contour (hillshade, contours) removed;
 *  - hidden helper layers (Blue Marble fallback, sat-only casings/coastlines) removed;
 *  - Satellite = Satellite Streets look: Sentinel-2 at the bottom of the stack with
 *    the ground fills hidden, roads / boundaries / labels on top.
 * Glyphs are the self-hosted Lexend / Barlow / D-DIN set in public/fonts/v2.
 */
type DisasterDbBasemapId = Exclude<BasemapId, 'none'>;

const STYLES: Record<DisasterDbBasemapId, unknown> = {
  'ddb-light': lightStyle,
  'ddb-dark': darkStyle,
  'ddb-streets': streetsStyle,
  'ddb-topo': topoStyle,
  'ddb-satellite': satelliteStyle,
};

/** Prefix keeps basemap source/layer ids clear of the inspected archive's ids. */
export const DDB_ID_PREFIX = 'ddb-';

export function isDisasterDbBasemap(basemap: BasemapId): basemap is DisasterDbBasemapId {
  return basemap !== 'none' && basemap in STYLES;
}

/** Root-safe glyph URL: respects Vite `base` so it works on any subpath. */
export function disasterDbGlyphsUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const root = base.startsWith('http') ? base : origin + (base.endsWith('/') ? base : base + '/');
  return `${root}fonts/v2/{fontstack}/{range}.pbf`;
}

export interface DisasterDbBasemapParts {
  sources: Record<string, SourceSpecification>;
  layers: LayerSpecification[];
  glyphs: string;
}

export function getDisasterDbBasemap(basemap: BasemapId): DisasterDbBasemapParts | null {
  if (!isDisasterDbBasemap(basemap)) return null;
  const style = STYLES[basemap] as unknown as StyleSpecification;
  const sources: Record<string, SourceSpecification> = {};
  for (const [id, src] of Object.entries(style.sources)) {
    sources[DDB_ID_PREFIX + id] = src as SourceSpecification;
  }
  const layers = style.layers.map((layer) => {
    const next = { ...layer, id: DDB_ID_PREFIX + layer.id } as LayerSpecification & { source?: string };
    if (typeof next.source === 'string') next.source = DDB_ID_PREFIX + next.source;
    return next as LayerSpecification;
  });
  return { sources, layers, glyphs: disasterDbGlyphsUrl() };
}
