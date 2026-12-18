import {
  Compression,
  FetchSource,
  FileSource,
  PMTiles,
  Protocol,
  TileType,
  type Header,
  type RangeResponse,
  type Source,
} from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { gunzipSync, inflateSync } from 'fflate';
import type {
  ArchiveInfo,
  InspectedTileLayer,
  InspectedTileResult,
  LayerConfig,
  PMTilesMetadata,
  RangeRequestLog,
  SampleArchive,
} from '../types/pmtiles';

export const SAMPLE_ARCHIVES: SampleArchive[] = [
  {
    id: 'firenze',
    title: 'Florence Vector Basemap',
    region: 'Italy',
    description: 'Protomaps OpenStreetMap vector extract covering roads, water, landuse, buildings, and places.',
    url: 'https://pmtiles.io/protomaps(vector)ODbL_firenze.pmtiles',
    formatLabel: 'MVT · z0–z14',
    kind: 'basemap',
  },
  {
    id: 'us-zcta',
    title: 'US Census ZIP Codes',
    region: 'United States',
    description: 'Polygon boundaries for 33,000+ US ZCTA5 postal areas ideal for attribute and overzoom inspection.',
    url: 'https://r2-public.protomaps.com/protomaps-sample-datasets/cb_2018_us_zcta510_500k.pmtiles',
    formatLabel: 'MVT · Polygon',
    kind: 'choropleth',
  },
  {
    id: 'nz-buildings',
    title: 'New Zealand Buildings',
    region: 'New Zealand',
    description: 'High-density building footprint dataset demonstrating PMTiles v3 clustering and leaf directories.',
    url: 'https://r2-public.protomaps.com/protomaps-sample-datasets/nz-buildings-v3.pmtiles',
    formatLabel: 'MVT · v3',
    kind: 'buildings',
  },
];

// Colorblind-safe cartographic palette for arbitrary dataset layers
export const LAYER_PALETTE = [
  '#2563EB', // Cobalt
  '#0D9488', // Teal
  '#D97706', // Amber
  '#DC2626', // Crimson
  '#7C3AED', // Indigo Violet
  '#059669', // Emerald
  '#DB2777', // Rose
  '#4F46E5', // Indigo
  '#EA580C', // Burnt Orange
  '#0284C7', // Sky Blue
  '#65A30D', // Olive Green
  '#9333EA', // Purple
];

const KNOWN_LAYER_COLORS: Record<string, string> = {
  water: '#3B82F6',
  ocean: '#2563EB',
  waterway: '#0EA5E9',
  earth: '#94A3B8',
  land: '#94A3B8',
  landcover: '#16A34A',
  landuse: '#10B981',
  park: '#15803D',
  natural: '#22C55E',
  roads: '#475569',
  transportation: '#475569',
  transit: '#7C3AED',
  rail: '#6366F1',
  buildings: '#D97706',
  building: '#D97706',
  boundaries: '#DC2626',
  boundary: '#DC2626',
  places: '#0F172A',
  place: '#0F172A',
  pois: '#DB2777',
  poi: '#DB2777',
  physical_line: '#0284C7',
  physical_point: '#0D9488',
  mask: '#64748B',
};

export function pickLayerColor(layerId: string, index: number): string {
  const lower = layerId.toLowerCase();
  if (KNOWN_LAYER_COLORS[lower]) {
    return KNOWN_LAYER_COLORS[lower];
  }
  for (const [k, color] of Object.entries(KNOWN_LAYER_COLORS)) {
    if (lower.includes(k)) {
      return color;
    }
  }
  return LAYER_PALETTE[index % LAYER_PALETTE.length];
}

// Single shared protocol instance registered once with MapLibre
let sharedProtocol: Protocol | null = null;

export function getPMTilesProtocol(): Protocol {
  if (!sharedProtocol) {
    sharedProtocol = new Protocol({ metadata: true, errorOnMissingTile: false });
  }
  return sharedProtocol;
}

let logSeq = 1;

function classifySection(offset: number, length: number, header: Header | null): RangeRequestLog['section'] {
  if (!header) {
    if (offset === 0 && length <= 16384) return 'header';
    return 'unknown';
  }
  if (offset === 0 && length <= 127) return 'header';
  if (
    offset >= header.rootDirectoryOffset &&
    offset < header.rootDirectoryOffset + header.rootDirectoryLength
  ) {
    return 'root-dir';
  }
  if (
    header.jsonMetadataLength > 0 &&
    offset >= header.jsonMetadataOffset &&
    offset < header.jsonMetadataOffset + header.jsonMetadataLength
  ) {
    return 'metadata';
  }
  if (
    header.leafDirectoryLength &&
    offset >= header.leafDirectoryOffset &&
    offset < header.leafDirectoryOffset + header.leafDirectoryLength
  ) {
    return 'leaf-dir';
  }
  if (offset >= header.tileDataOffset) {
    return 'tile-data';
  }
  if (offset === 0 && length <= 16384) return 'header';
  return 'unknown';
}

export class ProfiledSource implements Source {
  private inner: Source;
  private key: string;
  private sourceType: 'remote' | 'local';
  private onLog: (entry: RangeRequestLog) => void;
  public headerRef: Header | null = null;

  constructor(
    inner: Source,
    key: string,
    sourceType: 'remote' | 'local',
    onLog: (entry: RangeRequestLog) => void
  ) {
    this.inner = inner;
    this.key = key;
    this.sourceType = sourceType;
    this.onLog = onLog;
  }

  getKey(): string {
    return this.key;
  }

  async getBytes(
    offset: number,
    length: number,
    signal?: AbortSignal,
    etag?: string
  ): Promise<RangeResponse> {
    const start = performance.now();
    const id = logSeq++;
    const section = classifySection(offset, length, this.headerRef);
    try {
      const response = await this.inner.getBytes(offset, length, signal, etag);
      const durationMs = performance.now() - start;
      this.onLog({
        id,
        timestamp: Date.now(),
        offset,
        length: response.data.byteLength,
        durationMs,
        sourceType: this.sourceType,
        section,
        status: 'ok',
        etag: response.etag,
        cacheControl: response.cacheControl,
      });
      return response;
    } catch (err) {
      const durationMs = performance.now() - start;
      const message = err instanceof Error ? err.message : String(err);
      const aborted = signal?.aborted || message.toLowerCase().includes('abort');
      this.onLog({
        id,
        timestamp: Date.now(),
        offset,
        length,
        durationMs,
        sourceType: this.sourceType,
        section,
        status: aborted ? 'aborted' : 'error',
        error: message,
      });
      throw err;
    }
  }
}

export function extractDisplayName(input: string): string {
  try {
    const url = new URL(input);
    const segment = url.pathname.split('/').filter(Boolean).pop();
    return segment ? decodeURIComponent(segment) : url.hostname;
  } catch {
    return input.split('/').filter(Boolean).pop() || input;
  }
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('pmtiles://')) {
    return trimmed.slice('pmtiles://'.length);
  }
  return trimmed;
}

export async function openPMTilesArchive(
  input: { kind: 'url'; url: string } | { kind: 'file'; file: File },
  slot: 'primary' | 'compare',
  onLog: (entry: RangeRequestLog) => void
): Promise<{ pmtiles: PMTiles; info: ArchiveInfo }> {
  const protocol = getPMTilesProtocol();
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const key =
    input.kind === 'url'
      ? `tilelens-${slot}-${stamp}`
      : `tilelens-${slot}-file-${stamp}`;

  const innerSource: Source =
    input.kind === 'url'
      ? new FetchSource(normalizeUrl(input.url))
      : new FileSource(input.file);

  const profiled = new ProfiledSource(
    innerSource,
    key,
    input.kind === 'url' ? 'remote' : 'local',
    onLog
  );

  const pmtiles = new PMTiles(profiled);
  protocol.add(pmtiles);

  // Fetch header & metadata
  const header = await pmtiles.getHeader();
  profiled.headerRef = header;

  let metadata: PMTilesMetadata = {};
  try {
    const rawMeta = await pmtiles.getMetadata();
    if (rawMeta && typeof rawMeta === 'object') {
      metadata = rawMeta as PMTilesMetadata;
    }
  } catch {
    metadata = {};
  }

  // Build layers array from TileJSON vector_layers + tilestats enrichment
  const statsMap = new Map<string, { count?: number; geometry?: string }>();
  if (metadata.tilestats?.layers) {
    for (const st of metadata.tilestats.layers) {
      statsMap.set(st.layer, { count: st.count, geometry: st.geometry });
    }
  }

  const vectorLayers = Array.isArray(metadata.vector_layers) ? metadata.vector_layers : [];
  const layers: LayerConfig[] = vectorLayers.map((vl, idx) => {
    const stat = statsMap.get(vl.id);
    return {
      id: vl.id,
      color: pickLayerColor(vl.id, idx),
      visible: true,
      description: vl.description,
      minzoom: vl.minzoom,
      maxzoom: vl.maxzoom,
      fields: vl.fields || {},
      featureCount: stat?.count,
      dominantGeometry: stat?.geometry,
    };
  });

  // Sort layers nicely for basemap archives (polygons bottom -> lines -> points top)
  const orderScore = (id: string) => {
    const l = id.toLowerCase();
    if (l.includes('earth') || l === 'land' || l.includes('background')) return 1;
    if (l.includes('landcover') || l.includes('landuse') || l.includes('park')) return 2;
    if (l.includes('water') && !l.includes('way')) return 3;
    if (l.includes('building')) return 4;
    if (l.includes('waterway') || l.includes('physical_line')) return 5;
    if (l.includes('road') || l.includes('transport') || l.includes('transit') || l.includes('rail')) return 6;
    if (l.includes('boundar')) return 7;
    if (l.includes('poi') || l.includes('place') || l.includes('label')) return 9;
    return 5;
  };
  layers.sort((a, b) => orderScore(a.id) - orderScore(b.id));

  const displayName =
    metadata.name ||
    (input.kind === 'url' ? extractDisplayName(normalizeUrl(input.url)) : input.file.name);

  const info: ArchiveInfo = {
    key,
    displayName,
    sourceType: input.kind === 'url' ? 'remote' : 'local',
    url: input.kind === 'url' ? normalizeUrl(input.url) : undefined,
    fileSize: input.kind === 'file' ? input.file.size : undefined,
    header,
    metadata,
    layers,
    tileType: header.tileType,
    tileCompression: header.tileCompression,
    internalCompression: header.internalCompression,
    loadedAt: Date.now(),
  };

  return { pmtiles, info };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exp);
  return `${value >= 100 || exp === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exp]}`;
}

export function formatCount(num: number): string {
  if (!Number.isFinite(num)) return '—';
  return new Intl.NumberFormat('en-US').format(num);
}

export function formatTileType(type: TileType): string {
  switch (type) {
    case TileType.Mvt:
      return 'MVT (Vector)';
    case TileType.Png:
      return 'PNG (Raster)';
    case TileType.Jpeg:
      return 'JPEG (Raster)';
    case TileType.Webp:
      return 'WebP (Raster)';
    case TileType.Avif:
      return 'AVIF (Raster)';
    case TileType.Mlt:
      return 'MLT (MapLibre Vector)';
    default:
      return 'Unknown';
  }
}

export function isRasterTileType(type: TileType): boolean {
  return (
    type === TileType.Png ||
    type === TileType.Jpeg ||
    type === TileType.Webp ||
    type === TileType.Avif
  );
}

export function formatCompression(c: Compression): string {
  switch (c) {
    case Compression.None:
      return 'None';
    case Compression.Gzip:
      return 'Gzip';
    case Compression.Brotli:
      return 'Brotli';
    case Compression.Zstd:
      return 'Zstd';
    default:
      return 'Unknown';
  }
}

export function formatCoord(val: number, isLat: boolean): string {
  const dir = isLat ? (val >= 0 ? 'N' : 'S') : val >= 0 ? 'E' : 'W';
  return `${Math.abs(val).toFixed(4)}° ${dir}`;
}

export function lngLatToTile(lng: number, lat: number, zoom: number): { z: number; x: number; y: number } {
  const z = Math.max(0, Math.min(22, Math.floor(zoom)));
  const n = Math.pow(2, z);
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const x = Math.max(0, Math.min(n - 1, Math.floor(((lng + 180) / 360) * n)));
  const latRad = (clampedLat * Math.PI) / 180;
  const y = Math.max(
    0,
    Math.min(
      n - 1,
      Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n)
    )
  );
  return { z, x, y };
}

export function tileToBbox(z: number, x: number, y: number): [number, number, number, number] {
  const n = Math.pow(2, z);
  const west = (x / n) * 360 - 180;
  const east = ((x + 1) / n) * 360 - 180;
  const north = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  const south = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 1)) / n))) * 180) / Math.PI;
  return [west, south, east, north];
}

export function explainLoadError(err: unknown, url?: string): { title: string; hint: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('cors')) {
    return {
      title: 'Network or CORS blocked this archive',
      hint: url
        ? 'Ensure the remote host sends Access-Control-Allow-Origin and supports HTTP Range requests (Accept-Ranges: bytes), or drop the local .pmtiles file directly onto the map.'
        : 'Could not reach the archive URL. Check connectivity and CORS headers.',
    };
  }
  if (lower.includes('magic') || lower.includes('pmtiles')) {
    return {
      title: 'Invalid PMTiles header',
      hint: 'The file does not begin with a valid PMTiles v3 signature. Verify the URL points directly to a .pmtiles archive and not an HTML error page.',
    };
  }
  if (lower.includes('404')) {
    return {
      title: 'Archive not found (HTTP 404)',
      hint: 'Double-check the URL path or choose one of the built-in sample archives.',
    };
  }
  if (lower.includes('403') || lower.includes('401')) {
    return {
      title: 'Access denied',
      hint: 'This archive requires authentication or a signed URL with read access.',
    };
  }
  return {
    title: 'Unable to open archive',
    hint: msg || 'Unexpected error while reading the PMTiles header.',
  };
}

function decompressMaybe(raw: Uint8Array, compression: Compression): Uint8Array {
  if (compression === Compression.Gzip || (raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b)) {
    return gunzipSync(raw);
  }
  if (compression === Compression.None) {
    return raw;
  }
  // Try inflate as a fallback for zlib streams
  try {
    return inflateSync(raw);
  } catch {
    return raw;
  }
}

function geometryToSvgPath(rings: Array<Array<{ x: number; y: number }>>, isPolygon: boolean): string {
  const parts: string[] = [];
  for (const ring of rings) {
    if (ring.length === 0) continue;
    parts.push(`M${ring[0].x},${ring[0].y}`);
    for (let i = 1; i < ring.length; i++) {
      parts.push(`L${ring[i].x},${ring[i].y}`);
    }
    if (isPolygon) parts.push('Z');
  }
  return parts.join(' ');
}

export async function inspectTileZxy(
  pmtiles: PMTiles,
  info: ArchiveInfo,
  z: number,
  x: number,
  y: number
): Promise<InspectedTileResult> {
  const start = performance.now();
  const compressionName = formatCompression(info.tileCompression);

  try {
    const res = await pmtiles.getZxy(z, x, y);
    const fetchDurationMs = performance.now() - start;

    if (!res || !res.data) {
      return {
        z,
        x,
        y,
        exists: false,
        compressedBytes: 0,
        decompressedBytes: 0,
        fetchDurationMs,
        tileType: isRasterTileType(info.tileType) ? 'raster' : 'vector',
        compressionName,
        layers: [],
        totalFeatures: 0,
        extent: 4096,
      };
    }

    const rawBytes = new Uint8Array(res.data);
    const compressedBytes = rawBytes.byteLength;

    if (isRasterTileType(info.tileType)) {
      const mime =
        info.tileType === TileType.Png
          ? 'image/png'
          : info.tileType === TileType.Jpeg
            ? 'image/jpeg'
            : info.tileType === TileType.Webp
              ? 'image/webp'
              : 'image/avif';
      const blob = new Blob([rawBytes], { type: mime });
      const rasterUrl = URL.createObjectURL(blob);
      return {
        z,
        x,
        y,
        exists: true,
        compressedBytes,
        decompressedBytes: compressedBytes,
        fetchDurationMs,
        tileType: 'raster',
        compressionName,
        rasterUrl,
        layers: [],
        totalFeatures: 0,
        extent: 256,
      };
    }

    // Vector MVT decode
    let decodedBytes: Uint8Array;
    try {
      decodedBytes = decompressMaybe(rawBytes, info.tileCompression);
    } catch {
      decodedBytes = rawBytes;
    }

    const tile = new VectorTile(new PbfReader(decodedBytes));
    const layerColorMap = new Map(info.layers.map((l) => [l.id, l.color]));
    const layers: InspectedTileLayer[] = [];
    let totalFeatures = 0;
    let extent = 4096;

    const MAX_SVG_PATHS_PER_LAYER = 180;
    const MAX_POINTS_PER_LAYER = 200;

    const layerNames = Object.keys(tile.layers);
    layerNames.forEach((name, idx) => {
      const layer = tile.layers[name];
      extent = layer.extent || extent;
      let points = 0;
      let lines = 0;
      let polygons = 0;
      const svgPaths: string[] = [];
      const pointCoords: Array<[number, number]> = [];

      for (let i = 0; i < layer.length; i++) {
        const feat = layer.feature(i);
        const type = feat.type; // 1=Point, 2=LineString, 3=Polygon
        totalFeatures += 1;

        if (type === 1) {
          points += 1;
          if (pointCoords.length < MAX_POINTS_PER_LAYER) {
            const geom = feat.loadGeometry();
            for (const ring of geom) {
              for (const pt of ring) {
                if (pointCoords.length < MAX_POINTS_PER_LAYER) {
                  pointCoords.push([pt.x, pt.y]);
                }
              }
            }
          }
        } else if (type === 2) {
          lines += 1;
          if (svgPaths.length < MAX_SVG_PATHS_PER_LAYER) {
            svgPaths.push(geometryToSvgPath(feat.loadGeometry(), false));
          }
        } else if (type === 3) {
          polygons += 1;
          if (svgPaths.length < MAX_SVG_PATHS_PER_LAYER) {
            svgPaths.push(geometryToSvgPath(feat.loadGeometry(), true));
          }
        }
      }

      layers.push({
        name,
        extent: layer.extent || 4096,
        featureCount: layer.length,
        points,
        lines,
        polygons,
        svgPaths,
        pointCoords,
        color: layerColorMap.get(name) || pickLayerColor(name, idx),
      });
    });

    return {
      z,
      x,
      y,
      exists: true,
      compressedBytes,
      decompressedBytes: decodedBytes.byteLength,
      fetchDurationMs,
      tileType: 'vector',
      compressionName,
      layers,
      totalFeatures,
      extent,
    };
  } catch (err) {
    return {
      z,
      x,
      y,
      exists: false,
      compressedBytes: 0,
      decompressedBytes: 0,
      fetchDurationMs: performance.now() - start,
      tileType: isRasterTileType(info.tileType) ? 'raster' : 'vector',
      compressionName,
      layers: [],
      totalFeatures: 0,
      extent: 4096,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function getArchiveBounds(header: Header): [[number, number], [number, number]] {
  const minLon = Math.max(-180, Math.min(180, header.minLon));
  const maxLon = Math.max(-180, Math.min(180, header.maxLon));
  const minLat = Math.max(-85, Math.min(85, header.minLat));
  const maxLat = Math.max(-85, Math.min(85, header.maxLat));
  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}
